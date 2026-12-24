// Optional integration test. Run after npm run build with Playwright and Chrome available.
// All Tauri calls are simulated. No connections leave the test browser.
const { chromium } = require('playwright'),path=require('path'),assert=require('node:assert');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']});
try {
for(const tmux of [false,true]){
const page=await browser.newPage({viewport:{width:1150,height:760}})
page.setDefaultTimeout(4500)
const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
await page.route('**/*',r=>r.fulfill({path:path.join(process.cwd(),'dist',new URL(r.request().url()).pathname==='/'?'index.html':new URL(r.request().url()).pathname)}))
await page.addInitScript(tmux=>{
// Keyword colours are off unless the user turned them on.
if(!localStorage.getItem('myterm.mac.design.v1'))localStorage.setItem('myterm.mac.design.v1',JSON.stringify({width:248,ui:14,size:14,font:'Menlo',highlight:true,custom:false,palette:['#10151d','#19212d','#e6eef6','#73e2c1'],tones:['#ff7479','#ffce39','#8cdb70','#64afff','#a49bff','#ec79b7']}))
Object.defineProperty(navigator,'platform',{value:'MacIntel'})
let channel;window.send=text=>channel.onmessage({event:'data',data:[...new TextEncoder().encode(text)]})
window.writes=[]
window.__TAURI_INTERNALS__={transformCallback:()=>1,invoke:async(cmd,args)=>{
if(cmd==='ssh_connect'){channel=args.onEvent;return {id:'demo',os:null,resumeId:tmux?'sample':null}}
if(cmd==='ssh_write'){window.writes.push(new TextDecoder().decode(new Uint8Array(args.data)));return}
if(cmd==='ssh_scrollback')throw Error('Unexpected snapshot')
return {ssh_history:['pwd','ls -la','export TOKEN=test'],hosts_list:[{label:'Demo',port:22,id:'1',username:'dev',os:'ubuntu',host:'example.org',group:'',authMethod:'agent'}],settings_get:{theme:'midnight',librarySeeded:true,aiProvider:'ollama',ollamaUrl:'',ollamaModel:''},sync_status:{enabled:false}}[cmd]??[]}}
},tmux)
await page.goto('http://localhost/');await page.locator('.mac-connect').first().click()
await page.locator('.xterm-screen').waitFor()
let screen=page.locator('.xterm-rows'),slider=page.locator('.xterm .scrollbar.vertical .slider')
for(const width of [640,1150]){
  await page.setViewportSize({width,height:760})
  assert.equal(await page.locator('.sidebar').isVisible(),false)
  const area=await page.locator('.term-host').boundingBox()
  assert(area.x<=14 && area.width>=width-16 && area.y<=52 && area.height>=700)
  assert.equal(await page.locator('.topbar .term-buttons').count(),1)
  assert.equal(await page.locator('.scroll-live,.tmux-snapshot').count(),0)
}
if(!tmux){
await page.evaluate(()=>send(Array.from({length:10000},(_,i)=>'line '+i+'\r\n').join('')))
await page.waitForFunction(()=>document.querySelector('.xterm-rows').textContent.includes('line 9999'))
await page.waitForTimeout(1200)
assert.equal(await page.locator('.xterm .scrollbar.vertical').count(),1)
let rect=await slider.boundingBox();assert(rect.height>0)
await page.mouse.move(370,330);await page.mouse.wheel(0,-1500)
await page.waitForFunction(()=>!document.querySelector('.xterm-rows').textContent.includes('line 9999'))
await page.waitForTimeout(200)
let first=()=>screen.locator(':scope > div').first().textContent()
let before=await first();await page.evaluate(()=>send('next\r\n'.repeat(8)));await page.waitForTimeout(200);assert.equal(await first(),before)
await page.locator('.tab.fixed').first().click();await page.locator('.sidebar').waitFor()
await page.locator('.tab:not(.fixed)').first().click()
await page.waitForTimeout(200);assert.equal(await first(),before)
await page.mouse.move(340,350);await page.mouse.wheel(0,500000);await page.waitForFunction(()=>document.querySelector('.xterm-rows').textContent.includes('next'))
await page.mouse.move(1139,400);await page.waitForTimeout(180);rect=await slider.boundingBox();await page.mouse.move(rect.x+4,rect.y+5);await page.mouse.down();await page.mouse.move(rect.x+4,rect.y-200,{steps:6});await page.mouse.up();await page.waitForFunction(()=>!document.querySelector('.xterm-rows').textContent.includes('line 9999'))
rect=await slider.boundingBox()
await page.mouse.move(rect.x+5,rect.y+5)
await page.mouse.down()
await page.mouse.move(rect.x+5,759,{steps:8})
await page.mouse.up()
await page.waitForFunction(()=>document.querySelector('.xterm-rows').textContent.includes('next'))
await page.evaluate(()=>send('ERROR Connection refused 10.0.2.12\r\nWARN retry\r\nOK connected\r\nINFO online\r\nDEBUG test\r\n\x1b[32mERROR\x1b[0m green\r\n'))
await page.waitForTimeout(550)
const colors = await page.locator('.xterm-rows span').evaluateAll(ns=>ns.map(n=>getComputedStyle(n).color))
for(const rgb of ['255, 116, 121','255, 206, 57','140, 219, 112','100, 175, 255','164, 155, 255','236, 121, 183','74, 222, 128'])
  assert(colors.includes('rgb('+rgb+')'),rgb)
await page.locator('[title=History]').click()
await page.locator('.command-drawer .snippet-item').first().waitFor()
assert.equal(await page.locator('.command-drawer .snippet-item').count(),2)

await page.locator('.command-drawer .snippet-item').first().click()
assert.deepEqual(await page.evaluate(()=>writes),['ls -la'])
await page.locator('.term-buttons [title=Snippets]').click()
await page.locator('.snippet-panel').waitFor()
console.log('10k idle wheel stream tab jump drag ok')
}else{
// Regression: on tmux startup without mouse reporting, both normal and
// application cursor modes used to send Up/Down to the shell.
for (const mode of ['h','l']) {
  await page.evaluate(mode=>send('\x1b[?1049h\x1b[?1'+mode+'Waiting for mouse'),mode)
  await page.waitForTimeout(150)
  await page.mouse.move(380,390)
  for (const delta of [-120, 120, -4, -6, -9, 14, 6]) await page.mouse.wheel(0,delta)
  await page.waitForTimeout(150)
  assert.deepEqual(await page.evaluate(()=>writes),[])
}
await page.keyboard.press('ArrowUp')
await page.waitForFunction(()=>writes.length===1)
assert.deepEqual(await page.evaluate(()=>writes.splice(0)),['\x1b[A'])
// Simulate tmux alternate screen with mouse reporting and SGR coordinates.
await page.evaluate(()=>send('\x1b[?1049h\x1b[?1002h\x1b[?1006hHello tmux 127.0.0.1'))
await page.waitForTimeout(300)
await page.mouse.move(380,390);await page.mouse.wheel(0,-120)
await page.waitForFunction(()=>writes.some(w=>w.startsWith('\x1b[<64;')))
await page.mouse.wheel(0,120)
await page.waitForFunction(()=>writes.some(w=>w.startsWith('\x1b[<65;')))
assert.equal(await page.locator('.tmux-snapshot,.scroll-live').count(),0)
assert((await screen.textContent()).includes('Hello tmux'))
assert(await screen.locator('span').evaluateAll(ns=>ns.some(n=>getComputedStyle(n).color==='rgb(236, 121, 183)')))
assert((await page.evaluate(()=>writes)).every(w=>/^\x1b\[<\d+;\d+;\d+[mM]$/.test(w)))
// Option-drag still selects text while tmux owns the mouse.
const box=await page.locator('.xterm-screen').boundingBox()
await page.evaluate(()=>send('\x1b[H\x1b[2Jcopy me'))
await page.waitForTimeout(200)
await page.keyboard.down('Alt')
await page.mouse.move(box.x+2,box.y+8);await page.mouse.down();await page.mouse.move(box.x+200,box.y+8,{steps:5});await page.mouse.up()
await page.keyboard.up('Alt')
assert.equal((await page.evaluate(()=>{const d=new DataTransfer();document.querySelector('.xterm-helper-textarea').dispatchEvent(new ClipboardEvent('copy',{clipboardData:d,bubbles:true,cancelable:true}));return d.getData('text/plain')})).trim(),'copy me')
console.log('tmux native wheel up/down, single terminal OK')
}
assert.deepEqual(errors,[]);await page.close()
}
}finally{await browser.close()}
})()
