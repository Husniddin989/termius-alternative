//! Interactive SSH shell sessions.
//!
//! Each session runs in its own tokio task that owns the SSH channel. The
//! frontend talks to it through an mpsc sender (input, resize, close) and
//! receives terminal output through a Tauri IPC channel.

use std::collections::HashMap;
use std::sync::Arc;

use russh::ChannelMsg;
use serde::Serialize;
use tauri::ipc::Channel;
use tokio::sync::{mpsc, Mutex};

use crate::complete;
use crate::conn::{establish, ConnectContext, ConnectRequest, Connection};

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "event", content = "data", rename_all = "camelCase")]
pub enum SshEvent {
    Data(Vec<u8>),
    Closed { reason: Option<String> },
}

enum Command {
    Input(Vec<u8>),
    Resize { cols: u32, rows: u32 },
    Close,
}

type Sessions = Arc<Mutex<HashMap<String, mpsc::UnboundedSender<Command>>>>;
#[derive(Clone)]
struct ShellConnection {
    conn: Arc<Connection>,
    resume_id: Option<String>,
}
type Connections = Arc<Mutex<HashMap<String, ShellConnection>>>;

fn capture_command(id: &str) -> anyhow::Result<String> {
    let uuid = uuid::Uuid::parse_str(id)?;
    Ok(format!("tmux capture-pane -p -S -10000 -t =myterm-{uuid}:"))
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Opened {
    pub id: String,
    pub os: Option<String>,
    pub resume_id: Option<String>,
}

// Only canonical UUIDs enter a remote command. Never recreate a missing
// shell during recovery: the user must know when their process ended.
fn tmux_command(id: &str, resume: bool) -> anyhow::Result<String> {
    let uuid = uuid::Uuid::parse_str(id)?;
    let verb = if resume { "attach-session -d -t =" } else { "new-session -s " };
    Ok(format!("exec tmux {verb}myterm-{uuid}"))
}

#[derive(Default)]
pub struct SessionManager {
    sessions: Sessions,
    /// The connection behind each session, for side requests (completions).
    connections: Connections,
}

impl SessionManager {
    pub async fn open(
        &self,
        req: ConnectRequest,
        ctx: &ConnectContext,
        (cols, rows): (u32, u32),
        on_event: Channel<SshEvent>,
        persistent: bool,
        resume_id: Option<String>,
    ) -> anyhow::Result<Opened> {
        let conn = Arc::new(establish(req, ctx).await?);
        let os = conn.detect_os().await;
        let mut channel = conn.handle.channel_open_session().await?;
        channel
            .request_pty(false, "xterm-256color", cols, rows, 0, 0, &[])
            .await?;
        let id = uuid::Uuid::new_v4().to_string();
        let resume_id = if persistent || resume_id.is_some() {
            let name = resume_id.as_deref().unwrap_or(&id);
            let command = tmux_command(name, resume_id.is_some())?;
            // A missing tmux prints an explicit error instead of silently
            // opening a nonpersistent shell.
            let check = "command -v tmux >/dev/null 2>&1 || { echo 'tmux unavailable. Disable persistent sessions in Settings or use a server with tmux.'; exit 127; }";
            channel.exec(false, format!("{check}; {command}")).await?;
            Some(name.to_owned())
        } else {
            channel.request_shell(false).await?;
            None
        };
        let (tx, mut rx) = mpsc::unbounded_channel::<Command>();
        self.sessions.lock().await.insert(id.clone(), tx);
        self.connections.lock().await.insert(id.clone(), ShellConnection { conn: conn.clone(), resume_id: resume_id.clone() });

        let sessions = self.sessions.clone();
        let connections = self.connections.clone();
        let session_id = id.clone();
        tokio::spawn(async move {
            let reason = loop {
                tokio::select! {
                    cmd = rx.recv() => match cmd {
                        Some(Command::Input(bytes)) => {
                            if let Err(e) = channel.data(&bytes[..]).await {
                                break Some(if conn.handle.is_closed() { "connection lost".to_owned() } else { e.to_string() });
                            }
                        }
                        Some(Command::Resize { cols, rows }) => {
                            let _ = channel.window_change(cols, rows, 0, 0).await;
                        }
                        Some(Command::Close) | None => break None,
                    },
                    msg = channel.wait() => match msg {
                        Some(ChannelMsg::Data { data })
                        | Some(ChannelMsg::ExtendedData { data, .. }) => {
                            if on_event.send(SshEvent::Data(data.to_vec())).is_err() {
                                break None;
                            }
                        }
                        Some(ChannelMsg::ExitStatus { exit_status }) => {
                            break Some(format!("exit status {exit_status}"));
                        }
                        Some(ChannelMsg::Eof) | Some(ChannelMsg::Close) => break None,
                        // The connection itself went away (network change, keep-alive timeout…).
                        None => break Some("connection lost".to_string()),
                        Some(_) => {}
                    },
                }
            };
            sessions.lock().await.remove(&session_id);
            connections.lock().await.remove(&session_id);
            let _ = channel.close().await;
            conn.disconnect().await;
            let _ = on_event.send(SshEvent::Closed { reason });
        });

        Ok(Opened { id, os, resume_id })
    }

    async fn send(&self, id: &str, cmd: Command) -> anyhow::Result<()> {
        let sessions = self.sessions.lock().await;
        let tx = sessions
            .get(id)
            .ok_or_else(|| anyhow::anyhow!("session {id} is closed"))?;
        tx.send(cmd)
            .map_err(|_| anyhow::anyhow!("session {id} is closed"))
    }

    pub async fn write(&self, id: &str, data: Vec<u8>) -> anyhow::Result<()> {
        self.send(id, Command::Input(data)).await
    }

    pub async fn resize(&self, id: &str, cols: u32, rows: u32) -> anyhow::Result<()> {
        self.send(id, Command::Resize { cols, rows }).await
    }

    async fn connection(&self, id: &str) -> anyhow::Result<Arc<Connection>> {
        Ok(self.shell(id).await?.conn)
    }

    // Read only the active pane belonging to this connection. No input is
    // injected into the user's shell, and the snapshot is never persisted.
    pub async fn scrollback(&self, id: &str) -> anyhow::Result<String> {
        let shell = self.shell(id).await?;
        let name = shell.resume_id.as_deref().ok_or_else(|| anyhow::anyhow!("Not a tmux session"))?;
        let out = shell.conn.exec(&capture_command(name)?, std::time::Duration::from_secs(5), 4194304)
            .await.filter(|s| !s.trim().is_empty() && s.len() < 4194304)
            .ok_or_else(|| anyhow::anyhow!("No tmux output available"))?;
        Ok(out)
    }

    async fn shell(&self, id: &str) -> anyhow::Result<ShellConnection> {
        self.connections
            .lock()
            .await
            .get(id)
            .cloned()
            .ok_or_else(|| anyhow::anyhow!("session {id} is closed"))
    }

    /// Entries of a remote directory, directories with a trailing "/".
    pub async fn list_dir(&self, id: &str, dir: &str) -> anyhow::Result<Vec<String>> {
        let conn = self.connection(id).await?;
        let out = conn
            .exec(&complete::list_command(dir), std::time::Duration::from_secs(5), 256 * 1024)
            .await
            .unwrap_or_default();
        Ok(complete::parse_listing(&out))
    }

    /// The user's shell history on the server, oldest first.
    pub async fn history(&self, id: &str) -> anyhow::Result<Vec<String>> {
        let conn = self.connection(id).await?;
        let out = conn
            .exec(complete::HISTORY_COMMAND, std::time::Duration::from_secs(5), 1024 * 1024)
            .await
            .unwrap_or_default();
        Ok(complete::parse_history(&out))
    }

    pub async fn close(&self, id: &str) {
        if let Some(tx) = self.sessions.lock().await.remove(id) {
            let _ = tx.send(Command::Close);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::conn::testing;
    use std::sync::Mutex as StdMutex;
    use std::time::Duration;
    use tauri::ipc::InvokeResponseBody;

    #[test]
    fn reconnect_attaches_to_only_the_original_session() {
        let id = uuid::Uuid::new_v4().to_string();
        assert_eq!(tmux_command(&id, false).unwrap(), format!("exec tmux new-session -s myterm-{id}"));
        assert_eq!(tmux_command(&id, true).unwrap(), format!("exec tmux attach-session -d -t =myterm-{id}"));
        assert!(tmux_command("not a session", true).is_err());
        assert!(capture_command("not a session").is_err());
        assert_eq!(capture_command(&id).unwrap(), format!("tmux capture-pane -p -S -10000 -t =myterm-{id}:"));
    }

    // Loopback only. Simulates a remote session manager without running shell commands.
    #[tokio::test]
    async fn dropped_transport_reconnects_with_same_tmux_name() {
        use russh::{server, ChannelId};
        use tokio::time::timeout;
        struct Peer(mpsc::UnboundedSender<String>);
        impl server::Handler for Peer {
            type Error = russh::Error;
            async fn auth_password(&mut self, _: &str, _: &str) -> Result<server::Auth, Self::Error> {
                Ok(server::Auth::Accept)
            }
            async fn channel_open_session(
                &mut self, _: russh::Channel<server::Msg>, reply: server::ChannelOpenHandle,
                _: &mut server::Session,
            ) -> Result<(), Self::Error> {
                reply.accept().await;
                Ok(())
            }
            async fn exec_request(
                &mut self, ch: ChannelId, data: &[u8], session: &mut server::Session,
            ) -> Result<(), Self::Error> {
                let cmd = String::from_utf8_lossy(data);
                if cmd.contains("exec tmux") {
                    self.0.send(cmd.into_owned()).unwrap();
                } else {
                    session.channel_success(ch)?;
                    let response = if cmd.starts_with("tmux capture-pane ") {
                        self.0.send(cmd.into_owned()).unwrap();
                        "saved pane output"
                    } else { "linux" };
                    session.data(ch, response.as_bytes().to_vec())?;
                    session.eof(ch)?;
                    session.close(ch)?;
                }
                Ok(())
            }
        }
        let ctx = testing::context();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let req = ConnectRequest {
            target: crate::conn::Target {
                host: "127.0.0.1".into(), port, username: "fixture".into(),
                auth: crate::conn::Auth::Password { password: "test".into() },
            },
            jump: None,
        };
        let cfg = Arc::new(server::Config {
            keys: vec![russh::keys::PrivateKey::random(&mut rand::rng(), russh::keys::Algorithm::Ed25519).unwrap()],
            ..Default::default()
        });
        let (tx, mut rx) = mpsc::unbounded_channel();
        let (sockets, mut drops) = mpsc::unbounded_channel();
        let task = tokio::spawn(async move {
            for _ in 0..2 {
                let (stream, _) = listener.accept().await.unwrap();
                let socket = stream.into_std().unwrap();
                sockets.send(socket.try_clone().unwrap()).unwrap();
                let stream = tokio::net::TcpStream::from_std(socket).unwrap();
                let running = server::run_stream(cfg.clone(), stream, Peer(tx.clone())).await.unwrap();
                tokio::spawn(async move { let _ = running.await; });
            }
        });
        let manager = SessionManager::default();
        let (events, output) = collecting_channel();
        timeout(Duration::from_secs(12), async {
            let first = manager.open(req.clone(), &ctx, (80, 24), events, true, None).await.unwrap();
            let name = first.resume_id.unwrap();
            assert!(rx.recv().await.unwrap().ends_with(&tmux_command(&name, false).unwrap()));
            assert_eq!(manager.scrollback(&first.id).await.unwrap(), "saved pane output");
            assert_eq!(rx.recv().await.unwrap(), capture_command(&name).unwrap());
            drops.recv().await.unwrap().shutdown(std::net::Shutdown::Both).unwrap();
            while !output.lock().unwrap().contains("closed") {
                tokio::time::sleep(Duration::from_millis(20)).await;
            }
            assert!(output.lock().unwrap().contains("connection lost"));
            assert!(manager.sessions.lock().await.is_empty());
            let next = manager.open(req, &ctx, (80, 24), collecting_channel().0, true, Some(name.clone())).await.unwrap();
            assert_ne!(next.id, first.id);
            assert!(rx.recv().await.unwrap().ends_with(&tmux_command(&name, true).unwrap()));
            assert_eq!(manager.scrollback(&next.id).await.unwrap(), "saved pane output");
            assert_eq!(rx.recv().await.unwrap(), capture_command(&name).unwrap());
            manager.close(&next.id).await;
            task.await.unwrap();
        }).await.unwrap();
        let _ = std::fs::remove_file(ctx.known_hosts);
    }

    fn collecting_channel() -> (Channel<SshEvent>, Arc<StdMutex<String>>) {
        let output = Arc::new(StdMutex::new(String::new()));
        let sink = output.clone();
        let channel = Channel::new(move |body| {
            if let InvokeResponseBody::Json(json) = body {
                sink.lock().unwrap().push_str(&json);
            }
            Ok(())
        });
        (channel, output)
    }

    /// Decodes the JSON byte arrays of `Data` events back into text.
    fn decoded(json: &str) -> String {
        let bytes: Vec<u8> = json
            .split(|c: char| !c.is_ascii_digit())
            .filter_map(|n| n.parse::<u8>().ok())
            .collect();
        String::from_utf8_lossy(&bytes).into_owned()
    }

    /// Runs against a real sshd, see `conn::testing::target_from_env`.
    /// Needs a home directory with `app/`, `My Files/` and some shell history.
    #[tokio::test]
    #[ignore]
    async fn completion_side_requests() {
        let ctx = testing::context();
        let manager = SessionManager::default();
        let Opened { id, .. } = manager
            .open(testing::request(), &ctx, (80, 24), Channel::new(|_| Ok(())), false, None)
            .await
            .unwrap();
        let home = manager.list_dir(&id, "~").await.unwrap();
        assert!(home.contains(&"app/".to_string()) && home.contains(&"My Files/".to_string()), "{home:?}");
        let sub = manager.list_dir(&id, "~/My Files").await.unwrap();
        assert!(sub.is_empty(), "{sub:?}");
        let root = manager.list_dir(&id, "/").await.unwrap();
        assert!(root.contains(&"etc/".to_string()), "{root:?}");
        // A hostile name is just a directory that doesn't exist.
        assert!(manager.list_dir(&id, "/tmp'; touch /tmp/pwned; '").await.unwrap().is_empty());
        assert!(!std::path::Path::new("/tmp/pwned").exists());
        let history = manager.history(&id).await.unwrap();
        assert!(history.contains(&"cd /var/log".to_string()) && history.contains(&"git status".to_string()), "{history:?}");
        manager.close(&id).await;
    }

    #[tokio::test]
    #[ignore]
    async fn password_shell_roundtrip() {
        let ctx = testing::context();
        let (channel, output) = collecting_channel();
        let manager = SessionManager::default();
        let Opened { id, os, .. } = manager
            .open(testing::request(), &ctx, (80, 24), channel, false, None)
            .await
            .unwrap();
        assert!(os.is_some(), "OS not detected");
        manager.resize(&id, 100, 30).await.unwrap();
        manager
            .write(&id, b"stty size; echo hello-$((40+2)); exit\n".to_vec())
            .await
            .unwrap();
        tokio::time::sleep(Duration::from_secs(2)).await;

        let text = output.lock().unwrap().clone();
        let shown = decoded(&text);
        assert!(shown.contains("hello-42"), "missing command output");
        assert!(shown.contains("30 100"), "pty resize not applied");
        assert!(text.contains("closed"), "no close event: {text}");
        assert!(manager.sessions.lock().await.is_empty(), "session not cleaned up");

        // The host key was learned on first use, so a reconnect is trusted.
        manager
            .open(testing::request(), &ctx, (80, 24), Channel::new(|_| Ok(())), false, None)
            .await
            .unwrap();
    }

    #[tokio::test]
    #[ignore]
    async fn shell_through_jump_host() {
        let ctx = testing::context();
        let (channel, output) = collecting_channel();
        let mut req = testing::request();
        req.jump = Some(testing::target_from_env());
        req.target.host = "localhost".into();
        let manager = SessionManager::default();
        let id = manager.open(req, &ctx, (80, 24), channel, false, None).await.unwrap().id;
        manager
            .write(&id, b"echo via-$((1+1))-jump; exit\n".to_vec())
            .await
            .unwrap();
        tokio::time::sleep(Duration::from_secs(2)).await;
        assert!(decoded(&output.lock().unwrap()).contains("via-2-jump"));
    }
}
