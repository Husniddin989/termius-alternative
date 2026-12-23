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
Object.defineProperty(navigator,'platform',{value:'MacIntel'})
let channel;window.send=text=>channel.onmessage({event:'data',data:[...new TextEncoder().encode(text)]})
window.writes=[]
window.__TAURI_INTERNALS__={transformCallback:()=>1,invoke:async(cmd,args)=>{
if(cmd==='ssh_connect'){channel=args.onEvent;return {id:'demo',os:null,resumeId:tmux?'sample':null}}
if(cmd==='ssh_write'){window.writes.push(new TextDecoder().decode(new Uint8Array(args.data)));return}
if(cmd==='ssh_scrollback')return 'older logs\r\n'.repeat(300)
return {ssh_history:['pwd','ls -la','export TOKEN=test'],hosts_list:[{label:'Demo',port:22,id:'1',username:'dev',os:'ubuntu',host:'example.org',group:'',authMethod:'agent'}],settings_get:{theme:'midnight',librarySeeded:true,aiProvider:'ollama',ollamaUrl:'',ollamaModel:''},sync_status:{enabled:false}}[cmd]??[]}}
},tmux)
await page.goto('http://localhost/');await page.locator('.mac-connect').first().click()
await page.locator('.xterm-screen').waitFor()
let screen=page.locator('.xterm-rows'),slider=page.locator('.xterm .scrollbar.vertical .slider')
if(!tmux){
await page.evaluate(()=>send(Array.from({length:10000},(_,i)=>'line '+i+'\r\n').join('')))
await page.waitForFunction(()=>document.querySelector('.xterm-rows').textContent.includes('line 9999'))
await page.waitForTimeout(1200)
assert.equal(await slider.evaluate(el=>getComputedStyle(el.parentElement).opacity),'1')
let rect=await slider.boundingBox();assert(rect.height>0)
await page.mouse.move(370,330);await page.mouse.wheel(0,-1500)
await page.locator('.scroll-live').waitFor()
await page.waitForTimeout(200)
let first=()=>screen.locator(':scope > div').first().textContent()
let before=await first();await page.evaluate(()=>send('next\r\n'.repeat(8)));await page.waitForTimeout(200);assert.equal(await first(),before)
await page.locator('.tab.fixed').first().click()
await page.locator('.tab:not(.fixed)').first().click()
await page.waitForTimeout(200);assert.equal(await first(),before)
await page.locator('.scroll-live').click()
await page.waitForFunction(()=>document.querySelector('.xterm-rows').textContent.includes('next'))
rect=await slider.boundingBox();await page.mouse.move(rect.x+4,rect.y+5);await page.mouse.down();await page.mouse.move(rect.x+4,rect.y-200,{steps:6});await page.mouse.up();await page.locator('.scroll-live').waitFor()
await page.locator('.scroll-live').click()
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
await page.evaluate(()=>send('\x1b[?1049hHello tmux'));await page.waitForTimeout(300)
await page.mouse.move(380,390);await page.mouse.wheel(0,-480)
await page.locator('.tmux-snapshot').waitFor()
assert((await page.locator('.tmux-snapshot').textContent()).includes('older logs'))
await page.keyboard.press('Escape');assert.equal(await page.locator('.tmux-snapshot').count(),0)
assert.deepEqual(await page.evaluate(()=>writes),[])
console.log('tmux snapshot escape no shell writes ok')
}
assert.deepEqual(errors,[]);await page.close()
}
}finally{await browser.close()}
})()
