import type { Snippet } from "./api";

/**
 * Built-in commands added to Snippets on first start (and on demand from
 * Settings). `<placeholder>` parts are meant to be edited, so snippets that
 * contain one are typed into the terminal without pressing Enter.
 */
const LIBRARY: Record<string, [name: string, command: string][]> = {
  System: [
    ["OS and kernel version", "cat /etc/os-release && uname -a"],
    ["Uptime and load", "uptime"],
    ["Memory usage", "free -h"],
    ["CPU info", "lscpu"],
    ["Hostname and IPs", "hostnamectl; hostname -I"],
    ["Who is logged in", "w"],
    ["Last logins", "last -n 20"],
    ["Reboot history", "last reboot | head"],
    ["System time and timezone", "timedatectl"],
    ["Kernel messages (errors)", "dmesg -T --level=err,warn | tail -50"],
  ],
  "Disk & Files": [
    ["Disk usage by filesystem", "df -h"],
    ["Biggest folders here", "du -h --max-depth=1 . 2>/dev/null | sort -rh | head -20"],
    ["Biggest files under /", "find / -xdev -type f -size +100M -exec ls -lh {} + 2>/dev/null | sort -k5 -rh | head -20"],
    ["Inode usage", "df -i"],
    ["Block devices", "lsblk -f"],
    ["Find file by name", "find / -name '<name>' 2>/dev/null"],
    ["Search text in files", "grep -rn '<text>' <dir>"],
    ["Files changed in last 24h", "find . -type f -mtime -1 -printf '%TY-%Tm-%Td %TH:%TM %p\\n' | sort -r | head -50"],
    ["Directory tree (2 levels)", "find . -maxdepth 2 -not -path '*/.*' | sort"],
    ["Clean apt cache", "sudo apt-get clean && sudo apt-get autoremove -y"],
  ],
  Processes: [
    ["Top CPU processes", "ps aux --sort=-%cpu | head -15"],
    ["Top memory processes", "ps aux --sort=-%mem | head -15"],
    ["Process tree", "ps -ejH | less"],
    ["Find process by name", "pgrep -af '<name>'"],
    ["Kill process by PID", "kill <pid>"],
    ["Force kill by name", "pkill -9 -f '<name>'"],
    ["Open files of a process", "lsof -p <pid>"],
    ["Interactive monitor", "htop || top"],
  ],
  Network: [
    ["Listening ports", "sudo ss -tulpn"],
    ["Established connections", "ss -tnp state established"],
    ["Who uses a port", "sudo lsof -i :<port>"],
    ["IP addresses", "ip -br addr"],
    ["Routing table", "ip route"],
    ["Public IP", "curl -s https://ifconfig.me; echo"],
    ["DNS lookup", "dig +short <domain>"],
    ["Test TCP port", "nc -zv <host> <port>"],
    ["HTTP headers of a URL", "curl -sI <url>"],
    ["Trace route", "traceroute <host>"],
    ["Bandwidth per connection", "sudo iftop -P"],
    ["Firewall status (ufw)", "sudo ufw status verbose"],
    ["Firewall rules (iptables)", "sudo iptables -L -n -v --line-numbers"],
  ],
  "Users & Permissions": [
    ["Current user and groups", "id"],
    ["List users with a shell", "grep -E '/(ba|z|fi)?sh$' /etc/passwd | cut -d: -f1"],
    ["Add user", "sudo adduser <user>"],
    ["Add user to sudo group", "sudo usermod -aG sudo <user>"],
    ["Change owner recursively", "sudo chown -R <user>:<group> <path>"],
    ["Fix SSH key permissions", "chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys"],
    ["Show authorized keys", "cat ~/.ssh/authorized_keys"],
    ["Failed SSH logins", "sudo grep 'Failed password' /var/log/auth.log | tail -20"],
  ],
  Packages: [
    ["Update package lists (apt)", "sudo apt update"],
    ["Upgrade packages (apt)", "sudo apt update && sudo apt upgrade -y"],
    ["Install package (apt)", "sudo apt install -y <package>"],
    ["Search package (apt)", "apt search <package>"],
    ["Upgradable packages (apt)", "apt list --upgradable"],
    ["Update packages (dnf)", "sudo dnf upgrade -y"],
    ["Install package (dnf)", "sudo dnf install -y <package>"],
    ["Install package (apk)", "sudo apk add <package>"],
  ],
  Services: [
    ["Running services", "systemctl list-units --type=service --state=running"],
    ["Failed services", "systemctl --failed"],
    ["Service status", "systemctl status <service>"],
    ["Restart service", "sudo systemctl restart <service>"],
    ["Enable and start service", "sudo systemctl enable --now <service>"],
    ["Service logs (follow)", "journalctl -u <service> -f"],
    ["Service logs (last hour)", "journalctl -u <service> --since '1 hour ago' --no-pager"],
    ["Cron jobs of current user", "crontab -l"],
    ["Timers", "systemctl list-timers"],
  ],
  Logs: [
    ["System log (follow)", "sudo journalctl -f"],
    ["Errors since boot", "journalctl -p err -b --no-pager | tail -50"],
    ["Syslog tail", "sudo tail -f /var/log/syslog"],
    ["Journal disk usage", "journalctl --disk-usage"],
    ["Shrink journal to 500M", "sudo journalctl --vacuum-size=500M"],
    ["Nginx access log", "sudo tail -f /var/log/nginx/access.log"],
    ["Nginx error log", "sudo tail -f /var/log/nginx/error.log"],
  ],
  Docker: [
    ["Running containers", "docker ps --format 'table {{.Names}}\\t{{.Status}}\\t{{.Ports}}'"],
    ["All containers", "docker ps -a"],
    ["Container resource usage", "docker stats --no-stream"],
    ["Container logs (follow)", "docker logs -f --tail 100 <container>"],
    ["Shell into container", "docker exec -it <container> sh"],
    ["Restart container", "docker restart <container>"],
    ["Images", "docker images"],
    ["Disk usage", "docker system df"],
    ["Remove unused data", "docker system prune -f"],
    ["Inspect container IP", "docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' <container>"],
  ],
  "Docker Compose": [
    ["Services status", "docker compose ps"],
    ["Start in background", "docker compose up -d"],
    ["Pull and recreate", "docker compose pull && docker compose up -d"],
    ["Logs (follow)", "docker compose logs -f --tail 100"],
    ["Restart a service", "docker compose restart <service>"],
    ["Stop and remove", "docker compose down"],
  ],
  Git: [
    ["Status", "git status -sb"],
    ["Pretty log", "git log --oneline --graph --decorate -20"],
    ["Pull with rebase", "git pull --rebase"],
    ["Branches by last commit", "git branch --sort=-committerdate"],
    ["Discard local changes", "git checkout -- . && git clean -fd"],
    ["Undo last commit (keep changes)", "git reset --soft HEAD~1"],
    ["Stash changes", "git stash push -m '<message>'"],
    ["Show remote URLs", "git remote -v"],
  ],
  Nginx: [
    ["Test config", "sudo nginx -t"],
    ["Reload", "sudo nginx -t && sudo systemctl reload nginx"],
    ["Enabled sites", "ls -l /etc/nginx/sites-enabled/"],
    ["Full effective config", "sudo nginx -T | less"],
  ],
  Databases: [
    ["PostgreSQL shell", "sudo -u postgres psql"],
    ["PostgreSQL databases", "sudo -u postgres psql -c '\\l'"],
    ["PostgreSQL active queries", "sudo -u postgres psql -c \"SELECT pid, state, now() - query_start AS age, query FROM pg_stat_activity WHERE state <> 'idle' ORDER BY age DESC;\""],
    ["PostgreSQL dump", "sudo -u postgres pg_dump <db> | gzip > <db>-$(date +%F).sql.gz"],
    ["MySQL shell", "sudo mysql"],
    ["Redis ping", "redis-cli ping"],
    ["Redis memory info", "redis-cli info memory"],
  ],
  Kubernetes: [
    ["Pods in all namespaces", "kubectl get pods -A"],
    ["Pods not running", "kubectl get pods -A --field-selector=status.phase!=Running"],
    ["Pod logs (follow)", "kubectl logs -f <pod> -n <namespace>"],
    ["Describe pod", "kubectl describe pod <pod> -n <namespace>"],
    ["Shell into pod", "kubectl exec -it <pod> -n <namespace> -- sh"],
    ["Node resource usage", "kubectl top nodes"],
    ["Recent events", "kubectl get events -A --sort-by=.lastTimestamp | tail -30"],
    ["Restart deployment", "kubectl rollout restart deployment/<name> -n <namespace>"],
  ],
  "SSL & Security": [
    ["Certificate expiry of a site", "echo | openssl s_client -servername <domain> -connect <domain>:443 2>/dev/null | openssl x509 -noout -dates"],
    ["Certbot certificates", "sudo certbot certificates"],
    ["Renew certificates (dry run)", "sudo certbot renew --dry-run"],
    ["Fail2ban status", "sudo fail2ban-client status sshd"],
    ["Generate SSH key", "ssh-keygen -t ed25519 -C '<email>'"],
    ["Random password", "openssl rand -base64 24"],
  ],
  Archives: [
    ["Create tar.gz", "tar -czf <archive>.tar.gz <path>"],
    ["Extract tar.gz", "tar -xzf <archive>.tar.gz"],
    ["List tar.gz contents", "tar -tzf <archive>.tar.gz | less"],
    ["Zip a folder", "zip -r <archive>.zip <folder>"],
    ["Unzip", "unzip <archive>.zip"],
  ],
};

/** Stable ids, so the same built-in snippet is one record on every synced device. */
function libraryId(category: string, name: string) {
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `lib-${slug(category)}-${slug(name)}`;
}

const ADDITIONS: typeof LIBRARY = {
  "Server health": [
    ["Quick health check", "uptime && free -h && df -h /"],
    ["CPU and memory pressure samples", "vmstat 1 5"],
    ["Disk latency and utilization", "iostat -xz 1 3"],
    ["Swap devices", "swapon --show"],
    ["Mounted filesystems", "findmnt -o TARGET,SOURCE,FSTYPE,SIZE,AVAIL"],
    ["Largest folders under /var", "sudo du -xhd1 /var | sort -rh | head -20"],
    ["Deleted files still held open", "sudo lsof +L1 | head -40"],
    ["Boot duration by service", "systemd-analyze blame | head -20"],
    ["Recent out of memory events", "journalctl -k --since yesterday --no-pager | grep -Ei 'out of memory|oom-kill|killed process'"],
  ],
  Services: [
    ["Recent service errors", "journalctl -u '<service>' -p err -n 50 --no-pager"],
    ["Service restart count and exit status", "systemctl show '<service>' -p NRestarts -p ExecMainStatus -p ActiveEnterTimestamp"],
    ["Service dependencies", "systemctl list-dependencies '<service>' --no-pager"],
    ["Service enabled at boot", "systemctl is-enabled '<service>'"],
    ["Previous boot warnings", "journalctl -b -1 -p warning -n 100 --no-pager"],
    ["Recent cron activity", "journalctl -u cron -u crond --since today -n 50 --no-pager"],
  ],
  "HTTP & DNS": [
    ["HTTP status and response time", "curl -sS -o /dev/null --max-time 15 -w 'HTTP %{http_code} · %{time_total}s\\n' '<url>'"],
    ["DNS, TCP, TLS and first byte timings", "curl -sS -o /dev/null --max-time 20 -w 'DNS %{time_namelookup} TCP %{time_connect} TLS %{time_appconnect} TTFB %{time_starttransfer}\\n' '<url>'"],
    ["Follow redirect headers", "curl -sSIL --max-redirs 5 --max-time 20 '<url>'"],
    ["IPv4 and IPv6 DNS records", "dig +short A '<domain>' && dig +short AAAA '<domain>'"],
    ["Domain nameservers", "dig +short NS '<domain>'"],
    ["Local DNS resolver status", "resolvectl status"],
    ["Network interface errors", "ip -s link"],
    ["Socket usage summary", "ss -s"],
  ],
  Nginx: [
    ["Latest upstream errors", "sudo tail -n 1000 /var/log/nginx/error.log | grep upstream | tail -30"],
    ["Recent 5xx responses", "sudo tail -n 5000 /var/log/nginx/access.log | awk '$9 ~ /^5[0-9][0-9]$/' | tail -30"],
    ["HTTP status counts", "sudo tail -n 10000 /var/log/nginx/access.log | awk '{print $9}' | sort | uniq -c | sort -rn"],
    ["Nginx build options", "nginx -V 2>&1"],
  ],
  Docker: [
    ["Container restart counts", "docker ps -aq | xargs -r docker inspect --format '{{.Name}} {{.RestartCount}}'"],
    ["Unhealthy containers", "docker ps --filter health=unhealthy"],
    ["Stopped containers", "docker ps -a --filter status=exited"],
    ["Container logs from last 10 minutes", "docker logs --since 10m --tail 200 '<container>'"],
    ["Container health and exit code", "docker inspect -f '{{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}}' '<container>'"],
    ["Container port mappings", "docker port '<container>'"],
    ["Docker volumes", "docker volume ls"],
    ["Docker networks", "docker network ls"],
  ],
  "Docker Compose": [
    ["All Compose projects", "docker compose ls -a"],
    ["Validate Compose file", "docker compose config --quiet"],
    ["List configured service names", "docker compose config --services"],
    ["Recent service logs", "docker compose logs --since 15m --tail 100 '<service>'"],
    ["Service processes", "docker compose top"],
  ],
  PostgreSQL: [
    ["Database sizes", "sudo -u postgres psql -c 'SELECT datname, pg_size_pretty(pg_database_size(datname)) FROM pg_database ORDER BY pg_database_size(datname) DESC;'"],
    ["Connections by database and state", "sudo -u postgres psql -c 'SELECT datname, state, count(*) FROM pg_stat_activity GROUP BY 1,2 ORDER BY 3 DESC;'"],
    ["Blocked sessions", "sudo -u postgres psql -c 'SELECT pid, pg_blocking_pids(pid) AS blockers FROM pg_stat_activity WHERE cardinality(pg_blocking_pids(pid)) > 0;'"],
    ["Replication status", "sudo -u postgres psql -c 'SELECT application_name, state, sync_state, replay_lag FROM pg_stat_replication;'"],
    ["Largest tables", "sudo -u postgres psql -d '<db>' -c 'SELECT schemaname, relname, pg_size_pretty(pg_total_relation_size(relid)) FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 20;'"],
    ["Server readiness", "pg_isready"],
    ["Connection limit", "sudo -u postgres psql -c 'SHOW max_connections;'"],
  ],
  Databases: [
    ["MySQL database sizes", "sudo mysql -e 'SELECT table_schema, ROUND(SUM(data_length+index_length)/1048576,1) AS MiB FROM information_schema.tables GROUP BY table_schema ORDER BY MiB DESC;'"],
    ["MySQL server status", "sudo mysqladmin status"],
    ["Redis connected clients summary", "redis-cli INFO clients"],
    ["Redis persistence status", "redis-cli INFO persistence"],
    ["Redis key counts by database", "redis-cli INFO keyspace"],
  ],
  Git: [
    ["Unstaged changes summary", "git diff --stat"],
    ["Staged changes summary", "git diff --cached --stat"],
    ["Local commits ahead of upstream", "git log --oneline '@{upstream}..HEAD'"],
    ["Recent changes to a file", "git log -10 --oneline -- '<path>'"],
    ["Latest commit details", "git show --stat -1"],
    ["Saved stashes", "git stash list"],
  ],
  Kubernetes: [
    ["Current cluster context", "kubectl config current-context"],
    ["Namespaces", "kubectl get namespaces"],
    ["Deployment rollout status", "kubectl rollout status deployment/'<name>' -n '<namespace>' --timeout=30s"],
    ["Previous pod logs", "kubectl logs -p '<pod>' -n '<namespace>' --tail=100"],
    ["Pod resource usage", "kubectl top pods -n '<namespace>'"],
    ["Persistent volume claims", "kubectl get pvc -A"],
  ],
  "tmux & SSH": [
    ["List persistent sessions", "tmux list-sessions"],
    ["Attach to a named session", "tmux attach-session -t '<session>'"],
    ["Start a named session", "tmux new-session -s '<session>'"],
    ["List windows across sessions", "tmux list-windows -a"],
    ["Check SSH server configuration", "sudo sshd -t"],
  ],
  "Files & backups": [
    ["Preview folder sync", "rsync -avhn --itemize-changes -- '<source>/' '<destination>/'"],
    ["Verify gzip archive integrity", "gzip -tv -- '<archive>.gz'"],
    ["File checksum", "sha256sum -- '<file>'"],
    ["File ownership and permissions", "stat -- '<path>'"],
  ],
};

export const LIBRARY_VERSION = 2;

const entries = (library: typeof LIBRARY): Snippet[] => Object.entries(library).flatMap(([category, items]) =>
  items.map(([name, command]) => ({ id: libraryId(category, name), name, command, category })),
);

const additions = entries(ADDITIONS);
export const LIBRARY_SNIPPETS = [...entries(LIBRARY), ...additions];

/** Upgrade only the new batch. Never restore a previous batch on startup. */
export function missingBatch(seeded: boolean, version: number): Snippet[] {
  if (!seeded) return LIBRARY_SNIPPETS;
  return version < LIBRARY_VERSION ? additions : [];
}

/** True when the command has `<placeholder>` parts the user should fill in first. */
export const hasPlaceholder = (command: string) => /<[a-z][a-z0-9_ -]*>/i.test(command);
