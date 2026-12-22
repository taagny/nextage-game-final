import { test } from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { createServer } from "node:http"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { debuggerClient as rawDebuggerClient, until } from "./helpers.mjs"
import { renderStreamerSounds } from "./streamerAudioRender.mjs"

function debuggerClient(url) {
  const client = rawDebuggerClient(url)
  return {
    close: client.close,
    send(method, params) {
      let timer
      return Promise.race([
        client.send(method, params),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`CDP sem resposta: ${method}`)), 10000)
        })
      ]).finally(() => clearTimeout(timer))
    }
  }
}

async function listen(server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  return server.address().port
}

function eventFrame(event, data) {
  const body = Buffer.from(JSON.stringify({ event, data }))
  const header =
    body.length < 126
      ? Buffer.from([0x81, body.length])
      : Buffer.from([0x81, 126, body.length >> 8, body.length & 255])
  return Buffer.concat([header, body])
}

test(
  "Streamer no Chrome: regras, WebSocket, combos, pausa, recarga, meta e controle entre abas",
  { timeout: 180000 },
  async () => {
    const chrome = [
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
    ].find(existsSync)
    assert.ok(chrome, "Chrome ou Edge necessário.")
    mkdirSync(".firebase", { recursive: true })
    const profile = path.resolve(mkdtempSync(".firebase/streamer-browser-"))
    const sockets = new Set()
    const mock = createServer()
    mock.on("upgrade", (request, socket) => {
      const accept = createHash("sha1")
        .update(request.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
        .digest("base64")
      socket.write(
        `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`
      )
      sockets.add(socket)
      socket.on("error", () => {})
      socket.on("close", () => sockets.delete(socket))
      socket.on("data", (data) => {
        if ((data[0] & 15) === 8) socket.end(Buffer.from([0x88, 0]))
      })
    })
    const socketPort = await listen(mock)
    const reservation = createServer()
    const appPort = await listen(reservation)
    await new Promise((resolve) => reservation.close(resolve))
    let output = ""
    const app = spawn(
      process.execPath,
      [
        "node_modules/vite/bin/vite.js",
        "--host",
        "127.0.0.1",
        "--port",
        String(appPort),
        "--strictPort"
      ],
      {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          ...process.env,
          VITE_FIREBASE_API_KEY: "demo-key-streamer",
          VITE_FIREBASE_AUTH_DOMAIN: "demo-nextage-streamer.firebaseapp.com",
          VITE_FIREBASE_PROJECT_ID: "demo-nextage-streamer",
          VITE_FIREBASE_APP_ID: "1:123:web:streamer",
          VITE_CONTACT_EMAIL: "teste@example.invalid"
        }
      }
    )
    app.stdout.on("data", (data) => {
      output = (output + data).slice(-10000)
    })
    app.stderr.on("data", (data) => {
      output = (output + data).slice(-10000)
    })
    let browser, client, second
    const storageKey = "nextage:streamer:v1:demo-nextage-streamer:guest"
    const browserErrors = []
    try {
      await until(() => output.includes(`:${appPort}/`) || app.exitCode !== null)
      assert.equal(app.exitCode, null, output)
      browser = spawn(
        chrome,
        [
          "--headless=new",
          "--no-first-run",
          "--no-default-browser-check",
          "--mute-audio",
          "--remote-debugging-port=0",
          `--user-data-dir=${profile}`,
          "about:blank"
        ],
        { windowsHide: true, stdio: "ignore" }
      )
      await until(() => existsSync(path.join(profile, "DevToolsActivePort")))
      const port = readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split(/\r?\n/)[0]
      async function tab() {
        const target = await (
          await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })
        ).json()
        const c = debuggerClient(target.webSocketDebuggerUrl)
        await c.send("Page.enable")
        await c.send("Runtime.enable")
        await c.send("Network.enable")
        await c.send("Network.setBlockedURLs", {
          urls: [
            "*firestore.googleapis.com/*",
            "*identitytoolkit.googleapis.com/*",
            "*securetoken.googleapis.com/*"
          ]
        })
        await c.send("Page.addScriptToEvaluateOnNewDocument", {
          source: `window.confirm=()=>true; window.__streamerErrors=[]; window.addEventListener('error',e=>window.__streamerErrors.push(e.message)); window.addEventListener('unhandledrejection',e=>window.__streamerErrors.push(String(e.reason))); const NativeSocket=window.WebSocket; window.WebSocket=class extends NativeSocket{constructor(url,...args){super(url==='ws://localhost:21213/'?'ws://127.0.0.1:${socketPort}/':url,...args)}};`
        })
        await c.send("Page.addScriptToEvaluateOnNewDocument", {
          source: `window.__streamerAudio={contexts:0,tones:0};const NativeAudio=window.AudioContext;if(NativeAudio)window.AudioContext=class extends NativeAudio{constructor(...args){super(...args);window.__streamerAudio.contexts++}createOscillator(){window.__streamerAudio.tones++;return super.createOscillator()}};`
        })
        const evaluate = async (expression) => {
          const result = await c.send("Runtime.evaluate", {
            expression,
            returnByValue: true,
            awaitPromise: true
          })
          if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails))
          return result.result.value
        }
        await c.send("Page.navigate", { url: `http://127.0.0.1:${appPort}/streamer` })
        await until(() => evaluate("!!document.querySelector('.streamer-page')"))
        return { ...c, targetId: target.id, evaluate }
      }
      client = await tab()
      console.log("Streamer: página carregada.")
      const evaluate = client.evaluate
      const snapshot = () =>
        evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(storageKey)}))`)
      const click = async (text) => {
        await evaluate(
          `(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)});if(!b||b.disabled)throw Error('Botão indisponível: '+${JSON.stringify(text)});b.click()})()`
        )
        await delay(60)
      }
      const fill = async (selector, value) => {
        await evaluate(
          `(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Campo ausente');e.focus();e.select()})()`
        )
        await client.send("Input.insertText", { text: String(value) })
        await delay(30)
      }
      const label = async (name, value) => {
        const tag = await evaluate(
          `(()=>{const e=[...document.querySelectorAll('.streamer-rule-editor label')].find(l=>l.firstChild.textContent.trim()===${JSON.stringify(name)})?.querySelector('input,select');if(!e)throw Error('Campo ausente: '+${JSON.stringify(name)});e.id='streamer-test-field';return e.tagName})()`
        )
        if (tag === "SELECT")
          await evaluate(
            `(()=>{const e=document.getElementById('streamer-test-field');e.value=${JSON.stringify(String(value))};e.dispatchEvent(new Event('change',{bubbles:true}));e.removeAttribute('id')})()`
          )
        else {
          await fill("#streamer-test-field", value)
          await evaluate("document.getElementById('streamer-test-field')?.removeAttribute('id')")
        }
        await delay(30)
      }
      const sequence = async (expected) =>
        until(async () => (await snapshot())?.challenge?.sequence === expected)
      const showEffect = (name) =>
        until(() => evaluate(`!!document.querySelector('.streamer-effect[data-effect="${name}"]')`))
      async function captureEffect(name) {
        const screenshot = await client.send("Page.captureScreenshot", {
          format: "png",
          captureBeyondViewport: false
        })
        writeFileSync(
          path.join(profile, `efeito-${name}.png`),
          Buffer.from(screenshot.data, "base64")
        )
      }
      async function setVolume(value) {
        await evaluate(
          `(()=>{const e=document.getElementById('streamer-effect-volume');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`
        )
      }
      const sendGift = (
        giftId,
        count,
        end,
        id,
        groupId,
        type = 1,
        giftName = giftId === 5655 ? "Rose" : "Teste"
      ) => {
        for (const socket of sockets)
          socket.write(
            eventFrame("gift", {
              msgId: id,
              userId: "viewer-fixture",
              nickname: "Público fictício",
              giftId,
              giftName,
              giftType: type,
              repeatCount: count,
              repeatEnd: end,
              groupId
            })
          )
      }
      await until(() =>
        evaluate(
          "![...document.querySelectorAll('button')].find(b=>b.textContent==='Preparar desafio')?.disabled"
        )
      )
      await client.send("Emulation.setDeviceMetricsOverride", {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false
      })
      await click("Preparar desafio")
      assert.equal(await evaluate("!!document.querySelector('[name=lossMode]')"), false)
      assert.equal(await evaluate("document.querySelector('[name=penalty]').disabled"), false)
      assert.equal(await evaluate("document.querySelector('[name=penalty]').value"), "1")
      await fill("input[name='initial']", "20")
      await click("Iniciar desafio")
      await sequence(20)
      assert.equal(
        await evaluate("document.querySelector('.streamer-sound-toggle input').checked"),
        false
      )
      assert.equal(await evaluate("window.__streamerAudio.contexts"), 0)
      await client.send("Runtime.evaluate", {
        expression: "document.querySelector('.streamer-sound-toggle input').click()",
        userGesture: true
      })
      await until(() => evaluate("document.querySelector('.streamer-sound-toggle input').checked"))
      await click("Testar som")
      const previewTones = await evaluate("window.__streamerAudio.tones")
      assert.ok(previewTones > 3)
      for (const effect of [
        "losePoints",
        "resetSequence",
        "loseRound",
        "randomGuess",
        "revealLetters",
        "restoreAttempts",
        "blockKey"
      ]) {
        const beforePreview = await snapshot()
        const beforeTones = await evaluate("window.__streamerAudio.tones")
        await evaluate(
          `(()=>{const e=document.getElementById('streamer-sound-preview');e.value=${JSON.stringify(effect)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`
        )
        await click("Testar som")
        assert.ok((await evaluate("window.__streamerAudio.tones")) > beforeTones)
        assert.deepEqual(await snapshot(), beforePreview)
      }
      const tonesBeforeMute = await evaluate("window.__streamerAudio.tones")
      await setVolume(0)
      await renderStreamerSounds(evaluate, profile)
      assert.match(
        await evaluate("document.querySelector('.streamer-live-loss').innerText"),
        /Derrota: −1 vitória/
      )
      await click("Configurar interações")
      async function addRule(name, gift, effect, quantity, combo = "unit", event = "gift") {
        await click("Adicionar interação")
        await label("Nome da interação", name)
        await label("Quando acontecer", event)
        if (event === "gift") await label("Nome exato ou ID do presente", gift)
        await label("Executar", effect)
        const quantityLabel = {
          winWords: "Palavras",
          losePoints: "Pontos",
          revealLetters: "Letras",
          blockKey: "Segundos"
        }[effect]
        if (quantityLabel) await label(quantityLabel, quantity)
        if (event === "gift") await label("Combo de presentes", combo)
        await click("Salvar interação")
      }
      await addRule("Rosa ajuda", "5655", "winWords", 10)
      await addRule("Sabotagem", "999", "losePoints", 25)
      await addRule("Combo do bem", "1000", "winWords", 50, "end")
      assert.equal((await snapshot()).rules.length, 3)
      // O estado da regra e a ação do botão precisam ser inequívocos.
      await evaluate(
        "document.querySelectorAll('.streamer-rule').forEach(r=>r.querySelector('button').click())"
      )
      await until(async () => (await snapshot()).rules.every((rule) => !rule.enabled))
      assert.equal(
        await evaluate(
          "[...document.querySelectorAll('.streamer-rule')].every(r=>r.querySelector('button').textContent.trim()==='Ativar'&&r.querySelectorAll('button')[2].disabled)"
        ),
        true
      )
      assert.match(
        await evaluate("document.querySelector('.streamer-rules').innerText"),
        /Todas as regras estão desativadas/
      )
      await evaluate("document.querySelector('.streamer-close').click()")
      await click("Retomar interações")
      assert.match(
        await evaluate("document.querySelector('.streamer-sidebar').innerText"),
        /Nenhuma regra está ativa/
      )
      await click("Configurar interações")
      await evaluate(
        "document.querySelectorAll('.streamer-rule').forEach(r=>r.querySelector('button').click())"
      )
      await until(async () => (await snapshot()).rules.every((rule) => rule.enabled))
      assert.equal(
        await evaluate(
          "[...document.querySelectorAll('.streamer-rule')].every(r=>r.querySelector('button').textContent.trim()==='Desativar'&&!r.querySelectorAll('button')[2].disabled)"
        ),
        true
      )
      await evaluate(
        "document.querySelector('.streamer-rule').querySelectorAll('button')[2].click()"
      )
      await sequence(30)
      await showEffect("winWords")
      assert.equal(
        await evaluate("document.querySelector('.streamer-effect').dataset.simulated"),
        "true"
      )
      assert.equal(await evaluate("window.__streamerAudio.tones"), tonesBeforeMute)
      await evaluate("document.querySelector('.streamer-close').click()")
      await click("Retomar interações")
      await setVolume(35)
      await click("Conectar TikFinity")
      await until(() => sockets.size > 0)
      await until(() =>
        evaluate(
          "document.querySelector('.streamer-connection').textContent==='Aplicativo conectado'"
        )
      )
      sendGift(5655, 1, false, "a", "combo-a")
      sendGift(5655, 3, false, "b", "combo-a")
      sendGift(5655, 3, true, "c", "combo-a")
      await sequence(60)
      await showEffect("winWords")
      assert.equal(
        await evaluate("document.querySelector('.streamer-effect').dataset.simulated"),
        "false"
      )
      assert.match(
        await evaluate("document.querySelector('.streamer-effect').innerText"),
        /Público fictício/
      )
      assert.match(
        await evaluate("document.querySelector('.streamer-effect-source').innerText"),
        /combo ×3/
      )
      assert.equal(
        await evaluate("!!document.querySelector('.streamer-effect-icon [data-icon=rose]')"),
        true
      )
      assert.ok((await evaluate("window.__streamerAudio.tones")) > tonesBeforeMute)
      await captureEffect("rosa")
      assert.equal(
        await evaluate(
          "document.querySelector('.streamer-sidebar .streamer-gift-status code').textContent"
        ),
        "5655"
      )
      assert.match(
        await evaluate(
          "document.querySelector('.streamer-sidebar .streamer-gift-status').innerText"
        ),
        /Rose/
      )
      sendGift(9998, 1, true, "unmatched", "combo-unmatched", 0)
      await until(() =>
        evaluate(
          "document.querySelector('.streamer-sidebar .streamer-gift-status').textContent.includes('Nenhuma regra corresponde')"
        )
      )
      assert.equal((await snapshot()).challenge.sequence, 60)
      for (const socket of sockets) socket.destroy()
      await until(() => sockets.size === 0)
      await until(() => sockets.size > 0)
      await until(() =>
        evaluate(
          "document.querySelector('.streamer-connection').textContent==='Aplicativo conectado'"
        )
      )
      sendGift(5655, 3, true, "c", "combo-a")
      await delay(700)
      assert.equal((await snapshot()).challenge.sequence, 60)
      sendGift(999, 1, true, "d", "combo-b", 0)
      await sequence(35)
      await showEffect("losePoints")
      assert.match(
        await evaluate("document.querySelector('.streamer-effect').innerText"),
        /25 vitórias retiradas/
      )
      sendGift(1000, 2, false, "e", "combo-c")
      await delay(600)
      assert.equal((await snapshot()).challenge.sequence, 35)
      sendGift(1000, 4, true, "f", "combo-c")
      await sequence(85)
      await click("Pausar interações")
      sendGift(5655, 1, true, "paused", "combo-d")
      await until(() =>
        evaluate(
          "document.querySelector('.streamer-sidebar .streamer-gift-status').textContent.includes('Recebido com as interações pausadas')"
        )
      )
      await delay(600)
      await click("Retomar interações")
      sendGift(5655, 1, true, "paused", "combo-d")
      await delay(600)
      assert.equal((await snapshot()).challenge.sequence, 85)
      await until(async () => !(await snapshot()).round.over)
      const secret = (await snapshot()).round.secret
      async function key(key) {
        await client.send("Input.dispatchKeyEvent", { type: "keyDown", key })
        await client.send("Input.dispatchKeyEvent", { type: "keyUp", key })
      }
      for (const letter of secret) await key(letter)
      await key("Enter")
      await sequence(86)
      assert.equal((await snapshot()).challenge.stats.playedWins, 1)
      assert.equal((await snapshot()).challenge.stats.giftWords, 90)
      await click("Próxima palavra ↵")
      await key("A")
      await key("ArrowRight")
      await key("M")
      const beforeReload = await snapshot()
      // Reproduz uma sessão salva pela versão que ainda zerava em qualquer derrota.
      await evaluate(
        `(()=>{const k=${JSON.stringify(storageKey)},s=JSON.parse(localStorage.getItem(k));s.challenge.lossMode='reset';localStorage.setItem(k,JSON.stringify(s))})()`
      )
      await client.send("Page.reload", { ignoreCache: true })
      await until(() => evaluate("!!document.querySelector('.streamer-page')"))
      await until(() =>
        evaluate(
          "![...document.querySelectorAll('button')].find(b=>b.textContent==='Novo desafio')?.disabled"
        )
      )
      await until(async () => (await snapshot())?.challenge?.lossMode === "deduct")
      const afterReload = await snapshot()
      assert.deepEqual(afterReload.round.board, beforeReload.round.board)
      assert.equal(afterReload.round.secret, beforeReload.round.secret)
      assert.equal(afterReload.round.currentCol, beforeReload.round.currentCol)
      assert.equal(afterReload.challenge.sequence, 86)
      assert.equal(afterReload.challenge.lossMode, "deduct")
      assert.equal(afterReload.paused, true)
      assert.equal(afterReload.rules.length, 3)
      assert.equal(afterReload.feedback, undefined)
      assert.equal(await evaluate("!!document.querySelector('.streamer-effect')"), false)
      assert.equal(
        await evaluate("document.querySelector('.streamer-sound-toggle input').checked"),
        false
      )
      assert.equal(await evaluate("document.getElementById('streamer-effect-volume').value"), "35")
      assert.equal(await evaluate("window.__streamerAudio.contexts"), 0)
      assert.match(
        await evaluate(
          "document.querySelector('.streamer-sidebar .streamer-gift-status').innerText"
        ),
        /Nenhum presente reconhecido/
      )
      await click("Configurar interações")
      await addRule("GG perde a rodada", "1001", "loseRound", 1)
      await addRule("Galáxia zera tudo", "1002", "resetSequence", 1)
      await evaluate("document.querySelector('.streamer-close').click()")
      await click("Retomar interações")
      await click("Conectar TikFinity")
      await until(() =>
        evaluate(
          "document.querySelector('.streamer-connection').textContent==='Aplicativo conectado'"
        )
      )
      sendGift(1001, 1, true, "gg-loss", "combo-gg", 0)
      await sequence(85)
      await showEffect("loseRound")
      assert.match(
        await evaluate("document.querySelector('.streamer-effect').innerText"),
        /Rodada perdida · −1/
      )
      await captureEffect("gg")
      assert.equal((await snapshot()).challenge.stats.audienceLosses, 1)
      assert.equal((await snapshot()).round.over, true)
      sendGift(1002, 1, true, "galaxy-reset", "combo-galaxy", 0)
      await sequence(0)
      await showEffect("resetSequence")
      assert.equal(
        await evaluate("!!document.querySelector('.streamer-effect-icon [data-icon=galaxy]')"),
        true
      )
      await captureEffect("galaxia")
      assert.equal((await snapshot()).challenge.best, 86)
      assert.equal((await snapshot()).challenge.stats.audienceLosses, 1)

      // Cada presente tem sua identidade visual, mesmo quando três deles retiram pontos.
      await click("Novo desafio")
      await fill("input[name='initial']", "200")
      await click("Iniciar desafio")
      await sequence(200)
      await click("Configurar interações")
      await addRule("Rosquinha tira 10", "3000", "losePoints", 10)
      await addRule("Boné tira 25", "3001", "losePoints", 25)
      await addRule("Óculos tiram 50", "3002", "losePoints", 50)
      await addRule("Seguidor joga uma palavra", "", "randomGuess", 1, "unit", "follow")
      await addRule("Devolve uma tentativa", "3003", "restoreAttempts", 1)
      await addRule("Heart Me bloqueia", "7934", "blockKey", 3)
      await evaluate("document.querySelector('.streamer-close').click()")
      await click("Retomar interações")
      for (const [id, name, expected, icon] of [
        [3000, "Doughnut", 190, "donut"],
        [3001, "Cap", 165, "cap"],
        [3002, "Sunglasses", 115, "glasses"]
      ]) {
        sendGift(id, 1, true, `effect-${id}`, `combo-${id}`, 0, name)
        await sequence(expected)
        await until(() =>
          evaluate(`!!document.querySelector('.streamer-effect-icon [data-icon=${icon}]')`)
        )
        await captureEffect(icon)
      }
      for (const socket of sockets)
        socket.write(
          eventFrame("follow", {
            msgId: "follower",
            userId: "follower-fixture",
            nickname: "Novo seguidor fictício"
          })
        )
      await until(
        async () => (await snapshot()).round.currentRow === 1 || (await snapshot()).round.over
      )
      await showEffect("randomGuess")
      assert.match(
        await evaluate("document.querySelector('.streamer-effect').innerText"),
        /Novo seguidor/
      )
      await captureEffect("seguidor")
      // A palavra aleatória pode acertar; só devolvemos a tentativa quando ela foi consumida.
      if (!(await snapshot()).round.over) {
        sendGift(3003, 1, true, "restore-attempt", "combo-restore", 0)
        await until(async () => (await snapshot()).round.currentRow === 0)
        await showEffect("restoreAttempts")
        await captureEffect("tentativa")
      } else {
        await until(async () => !(await snapshot()).round.over)
      }
      sendGift(7934, 1, true, "heart-lock", "combo-heart", 0, "Heart Me")
      await until(() => evaluate("!!document.querySelector('.streamer-block-timer')"))
      const timerBefore = await evaluate(
        "document.querySelector('.streamer-block-timer').textContent"
      )
      assert.equal(
        await evaluate("!!document.querySelector('.streamer-stage .key[data-blocked]')"),
        true
      )
      await showEffect("blockKey")
      await captureEffect("heart-me")
      await until(() =>
        evaluate(
          `document.querySelector('.streamer-block-timer')?.textContent !== ${JSON.stringify(timerBefore)}`
        )
      )
      await until(async () => Object.keys((await snapshot()).round.blocked).length === 0)
      assert.equal(
        await evaluate("!!document.querySelector('.streamer-stage .key[data-blocked]')"),
        false
      )
      await click("Novo desafio")
      await fill("input[name='target']", "5")
      await click("Iniciar desafio")
      await sequence(0)
      await click("Configurar interações")
      await evaluate(
        "document.querySelector('.streamer-rule').querySelectorAll('button')[2].click()"
      )
      await sequence(10)
      assert.equal((await snapshot()).challenge.status, "complete")
      await evaluate("document.querySelector('.streamer-close').click()")
      await click("Definir próxima meta")
      await fill("input[name='target']", "20")
      await click("Salvar meta e manter progresso")
      assert.equal((await snapshot()).challenge.target, 20)
      assert.equal((await snapshot()).challenge.sequence, 10)

      await click("Próxima palavra ↵")

      // Pistas e sabotagens precisam caber no quadro junto com o teclado.
      await click("Configurar interações")
      await addRule("Pistas na tela vertical", "2000", "revealLetters", 5)
      await addRule("Bloqueio na tela vertical", "2001", "blockKey", 120)
      await evaluate(
        "[...document.querySelectorAll('.streamer-rule')].slice(-2).forEach(r=>r.querySelectorAll('button')[2].click())"
      )
      await until(
        async () =>
          (await snapshot()).round.hints.length === 5 &&
          Object.keys((await snapshot()).round.blocked).length === 1
      )
      await evaluate("document.querySelector('.streamer-close').click()")

      async function verticalLayout() {
        return evaluate(`(()=>{
          const stage=document.querySelector('.streamer-stage'), content=stage.querySelector('.streamer-stage-content'), frame=stage.getBoundingClientRect();
          const selectors=['.streamer-stage-brand','.streamer-live-goal','.game-tile','.streamer-board-messages','.keyboard-row','.streamer-stage-alert'];
          const outside=selectors.flatMap(s=>[...stage.querySelectorAll(s)].filter(e=>{const r=e.getBoundingClientRect();return r.height>0&&(r.left<frame.left-1||r.right>frame.right+1||r.top<frame.top-1||r.bottom>frame.bottom+1)}).map(()=>s));
          const keyboard=stage.querySelector('.keyboard')?.getBoundingClientRect(), alert=stage.querySelector('.streamer-stage-alert').getBoundingClientRect();
          return {width:frame.width,height:frame.height,ratio:frame.width/frame.height,outside,overflow:content.scrollHeight>content.clientHeight+1,overlap:!!keyboard&&keyboard.bottom>alert.top+1};
        })()`)
      }
      const layouts = []
      for (const theme of ["dark", "light"]) {
        await evaluate(`document.documentElement.dataset.theme=${JSON.stringify(theme)}`)
        for (const [width, height] of [
          [320, 740],
          [360, 640],
          [390, 844],
          [768, 1024],
          [900, 500],
          [1440, 900],
          [1080, 1920]
        ]) {
          await client.send("Emulation.setDeviceMetricsOverride", {
            width,
            height,
            deviceScaleFactor: 1,
            mobile: width < 600
          })
          await delay(60)
          const layout = await evaluate(
            `(()=>{const selectors=['.header','.header-left','.logo','.nav','.streamer-page','.streamer-score','.game-grid','.keyboard','.streamer-panel'];const outside=selectors.flatMap(s=>[...document.querySelectorAll(s)].filter(e=>{const r=e.getBoundingClientRect();return r.left < -1 || r.right > innerWidth+1}).map(()=>s));const logo=document.querySelector('.logo').getBoundingClientRect(),nav=document.querySelector('.nav').getBoundingClientRect();return {outside,headerOverlap:Math.min(logo.right,nav.right)-Math.max(logo.left,nav.left)>1&&Math.min(logo.bottom,nav.bottom)-Math.max(logo.top,nav.top)>1}})()`
          )
          layouts.push({ width, height, theme, ...layout })
          const vertical = await verticalLayout()
          layouts.at(-1).vertical = vertical
          assert.ok(Math.abs(vertical.ratio - 9 / 16) < 0.002, JSON.stringify(vertical))
          assert.deepEqual(vertical.outside, [], JSON.stringify(vertical))
          assert.equal(vertical.overflow, false, JSON.stringify(vertical))
          assert.equal(vertical.overlap, false, JSON.stringify(vertical))
          if (width === 1440) {
            const keyboardBottom = await evaluate(
              "document.querySelector('.keyboard').getBoundingClientRect().bottom"
            )
            assert.ok(
              keyboardBottom <= height,
              `Teclado fora da tela: ${keyboardBottom} > ${height}`
            )
          }
          const screenshot = await client.send("Page.captureScreenshot", {
            format: "png",
            captureBeyondViewport: false
          })
          writeFileSync(
            path.join(profile, `${theme}-${width}x${height}.png`),
            Buffer.from(screenshot.data, "base64")
          )
        }
      }
      writeFileSync(path.join(profile, "layouts.json"), JSON.stringify(layouts, null, 2))
      assert.deepEqual(
        layouts.filter((l) => l.outside.length || l.headerOverlap),
        [],
        JSON.stringify(layouts)
      )
      await client.send("Emulation.setDeviceMetricsOverride", {
        width: 390,
        height: 844,
        deviceScaleFactor: 1,
        mobile: true
      })
      await click("Configurar interações")
      const modalOverflow = await evaluate(
        "document.querySelector('.streamer-dialog').scrollWidth > document.querySelector('.streamer-dialog').clientWidth"
      )
      assert.equal(modalOverflow, false)
      await key("Escape")
      assert.equal(await evaluate("!!document.querySelector('.streamer-dialog')"), false)

      await client.send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-reduced-motion", value: "reduce" }]
      })
      await click("Configurar interações")
      await evaluate(
        "[...document.querySelectorAll('.streamer-rule')].at(-1).querySelectorAll('button')[2].click()"
      )
      await showEffect("blockKey")
      assert.equal(
        await evaluate(
          "getComputedStyle(document.querySelector('.streamer-effect')).animationName"
        ),
        "none"
      )
      assert.equal(
        await evaluate(
          "document.querySelector('.streamer-stage').getAnimations({subtree:true}).length"
        ),
        0
      )
      await key("Escape")
      await captureEffect("movimento-reduzido")
      await client.send("Emulation.setEmulatedMedia", { features: [] })

      // Captura ampliada em 1080 × 1920, sem os controles do painel.
      await client.send("Emulation.setDeviceMetricsOverride", {
        width: 1080,
        height: 1920,
        deviceScaleFactor: 1,
        mobile: false
      })
      await client.send("Page.bringToFront")
      const fullscreenButton = await evaluate(
        `(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent==='Tela cheia 9:16');b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`
      )
      await client.send("Input.dispatchMouseEvent", {
        type: "mousePressed",
        button: "left",
        clickCount: 1,
        ...fullscreenButton
      })
      await client.send("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        button: "left",
        clickCount: 1,
        ...fullscreenButton
      })
      await until(() =>
        evaluate("document.fullscreenElement?.classList.contains('streamer-stage')")
      )
      const fullscreen = await verticalLayout()
      assert.equal(fullscreen.width, 1080)
      assert.equal(fullscreen.height, 1920)
      assert.deepEqual(fullscreen.outside, [])
      assert.equal(fullscreen.overflow || fullscreen.overlap, false, JSON.stringify(fullscreen))
      const capture = await client.send("Page.captureScreenshot", { format: "png" })
      writeFileSync(
        path.join(profile, "transmissao-1080x1920.png"),
        Buffer.from(capture.data, "base64")
      )
      const beforeFullscreenExit = (await snapshot()).round.board
      await evaluate("document.exitFullscreen()")
      await until(() => evaluate("!document.fullscreenElement"))
      assert.deepEqual((await snapshot()).round.board, beforeFullscreenExit)

      second = await tab()
      await delay(700)
      assert.equal(
        await second.evaluate(
          "[...document.querySelectorAll('button')].find(b=>b.textContent==='Novo desafio').disabled"
        ),
        true
      )
      browserErrors.push(...(await evaluate("window.__streamerErrors")))
      await client.send("Target.closeTarget", { targetId: client.targetId })
      client.close()
      client = null
      await until(() =>
        second.evaluate(
          "![...document.querySelectorAll('button')].find(b=>b.textContent==='Novo desafio').disabled"
        )
      )
      assert.equal(
        await second.evaluate(
          `JSON.parse(localStorage.getItem(${JSON.stringify(storageKey)})).challenge.sequence`
        ),
        10
      )
      browserErrors.push(...(await second.evaluate("window.__streamerErrors")))
      assert.deepEqual(browserErrors, [])
      writeFileSync(
        path.join(profile, "verification.json"),
        JSON.stringify(
          {
            websocketFixture: true,
            source: "dados fictícios",
            checked: [
              "cadastro e persistência das regras",
              "botões de ativação, estado das regras e aviso de nenhuma regra ativa",
              "simulação durante pausa",
              "combos por unidade e encerramento",
              "deduplicação",
              "eventos descartados durante pausa",
              "vitória manual separada de bônus",
              "recarga com palavra e cursor",
              "migração da regra antiga de derrota sem perder progresso ou interações",
              "presente de derrota desconta um; somente reset explícito zera a sequência",
              "avisos por ação e ícones de Rosa, Rosquinha, Boné, Óculos, Galáxia e Heart Me",
              "combo visual e autoria do evento; simulador identificado como TESTE",
              "tentativa aleatória, devolução de tentativa e contagem regressiva de bloqueio",
              "áudio opt-in, volume zero silencioso e recarga sem sons ou animações antigos",
              "prévia individual dos oito sons sem alterar o desafio",
              "renderização offline dos oito sons, amplitude sem clipping, cauda e escala de volume",
              "preferência de movimento reduzido preserva avisos sem animações",
              "conclusão e extensão da meta",
              "14 layouts com quadro 9:16, pistas e tecla bloqueada",
              "tela cheia 1080 × 1920 e retorno sem perder a partida",
              "modal mobile e Escape",
              "controle exclusivo entre abas"
            ],
            browserErrors
          },
          null,
          2
        )
      )
      console.log(`Evidências locais: ${profile}`)
    } catch (error) {
      if (client) {
        try {
          writeFileSync(
            path.join(profile, "failure.json"),
            JSON.stringify(
              {
                error: String(error),
                state: await client.evaluate(`localStorage.getItem(${JSON.stringify(storageKey)})`),
                text: await client.evaluate("document.body.innerText")
              },
              null,
              2
            )
          )
        } catch {
          /* A página pode já estar fechada. */
        }
      }
      throw error
    } finally {
      client?.close()
      second?.close()
      browser?.kill()
      app.kill()
      for (const socket of sockets) socket.destroy()
      await new Promise((resolve) => mock.close(resolve))
    }
  }
)
