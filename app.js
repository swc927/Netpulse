// NetPulse by SWC logic
const $ = (sel) => document.querySelector(sel)

async function getJSON(url, init){
  const res = await fetch(url, { cache: "no-store", ...init })
  if(!res.ok) throw new Error("Request failed")
  return res.json()
}

// Try multiple services to get IP with details
async function getIPDetails(){
  // First try ipapi which returns many fields
  try{
    const data = await getJSON("https://ipapi.co/json/")
    return {
      ip: data.ip,
      version: data.version || "v4 or v6",
      city: data.city || "Unknown",
      region: data.region || "Unknown",
      country: data.country_name || data.country || "Unknown",
      isp: data.org || "Unknown",
      asn: data.asn || "Unknown"
    }
  }catch(e){}
  // Fallback to ipify for IP then enrich with ipwho.is
  try{
    const ipify = await getJSON("https://api.ipify.org?format=json")
    const detail = await getJSON(`https://ipwho.is/${ipify.ip}`)
    return {
      ip: detail.ip,
      version: detail.success && detail.connection && detail.connection.type || "v4 or v6",
      city: detail.city || "Unknown",
      region: detail.region || "Unknown",
      country: detail.country || "Unknown",
      isp: detail.connection && detail.connection.isp || "Unknown",
      asn: detail.connection && detail.connection.asn || "Unknown"
    }
  }catch(e){}
  // Final fallback
  return {
    ip: "Unavailable",
    version: "Unknown",
    city: "Unknown",
    region: "Unknown",
    country: "Unknown",
    isp: "Unknown",
    asn: "Unknown"
  }
}

function displayIP(info){
  $("#ip").textContent = info.ip
  $("#ipVer").textContent = info.version
  $("#city").textContent = info.city
  $("#region").textContent = info.region
  $("#country").textContent = info.country
  $("#isp").textContent = info.isp
  $("#asn").textContent = info.asn
}

function detectNetwork(){
  const online = navigator.onLine
  $("#online").textContent = online ? "Yes" : "No"

  const https = location.protocol === "https:"
  $("#https").textContent = https ? "HTTPS" : "HTTP"

  const navConn = navigator.connection || navigator.mozConnection || navigator.webkitConnection
  $("#etype").textContent = navConn && navConn.effectiveType || "Unknown"
  $("#downlink").textContent = navConn && typeof navConn.downlink === "number" ? navConn.downlink.toFixed(2) : "Unknown"
  $("#rtt").textContent = navConn && typeof navConn.rtt === "number" ? navConn.rtt.toString() : "Unknown"
  $("#saveData").textContent = navConn && navConn.saveData ? "On" : "Off"

  $("#browser").textContent = navigator.userAgent.split(") ").pop() || navigator.userAgent
  $("#platform").textContent = navigator.platform || "Unknown"

  return { online, https, navConn }
}

function computeSafety(){
  const { online, https, navConn } = detectNetwork()
  let score = 50
  const hints = []

  if(online){ score += 10 } else { hints.push("Device is offline") }
  if(https){ score += 20; hints.push("Page loaded over HTTPS which is good") } else { hints.push("Page loaded over HTTP which is risky") }

  if(navConn){
    if(navConn.effectiveType === "4g"){ score += 10; hints.push("Strong connection quality detected") }
    if(navConn.saveData){ score -= 10; hints.push("Data saver is enabled which may degrade quality") }
    if(typeof navConn.rtt === "number" && navConn.rtt > 250){ score -= 10; hints.push("High estimated latency") }
  }else{
    hints.push("Connection API not available so using conservative defaults")
  }

  // Bound score and label
  score = Math.max(0, Math.min(100, score))
  let label = "Caution"
  if(score >= 80) label = "Safe"
  else if(score <= 40) label = "Risk"

  $("#safetyScore").textContent = score.toString()
  $("#safetyLabel").textContent = label
  const list = $("#safetyHints")
  list.innerHTML = ""
  hints.forEach(h => {
    const li = document.createElement("li")
    li.textContent = h
    list.appendChild(li)
  })
}

async function firewallProbe(timeoutMs = 5000){
  const results = { host:false, srflx:false, relay:false }
  const config = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" }
    ]
  }
  const pc = new RTCPeerConnection(config)
  pc.createDataChannel("np")
  pc.onicecandidate = (e) => {
    if(e.candidate && e.candidate.candidate){
      const cand = e.candidate.candidate
      if(cand.includes(" typ host ")) results.host = true
      if(cand.includes(" typ srflx ")) results.srflx = true
      if(cand.includes(" typ relay ")) results.relay = true
    }
  }
  const offer = await pc.createOffer({ offerToReceiveAudio:false, offerToReceiveVideo:false })
  await pc.setLocalDescription(offer)

  await new Promise(resolve => setTimeout(resolve, timeoutMs))
  pc.close()
  return results
}

function displayFirewall(results){
  let level = 50
  let text = "Moderate"

  if(results.srflx){ level = 20; text = "Low" }
  if(results.host && !results.srflx){ level = 60; text = "Moderate" }
  if(!results.host && !results.srflx){ level = 90; text = "High" }

  $("#fwLevel").textContent = level.toString()
  $("#fwLabel").textContent = text
}

async function ping(url = "https://www.google.com/generate_204", count = 5, signal){
  const times = []
  for(let i=0;i<count;i++){
    const t0 = performance.now()
    try{
      await fetch(url, { cache: "no-store", mode: "no-cors", signal })
      const t1 = performance.now()
      times.push(t1 - t0)
    }catch(e){
      if (signal?.aborted) throw e
      times.push(1000)
    }
  }
  const avg = times.reduce((a,b)=>a+b,0)/times.length
  // Jitter as mean absolute deviation
  const jitter = times.reduce((a,t)=>a+Math.abs(t-avg),0)/times.length
  return { avg, jitter }
}

let testId = 0
let controller = null

async function downloadSpeed(bytes = 20000000){
  // Cloudflare speed endpoint supports CORS
  const url = `https://speed.cloudflare.com/__down?bytes=${bytes}`
  controller = new AbortController()
  const t0 = performance.now()
  let got = 0
  const res = await fetch(url, { cache: "no-store", signal: controller.signal })
  const reader = res.body.getReader()
  const total = bytes
  let done = false
  while(!done){
    const { value, done: end } = await reader.read()
    if(value) got += value.length
    done = end
    const pct = Math.round((got/total)*100)
    $("#progressBar").style.width = pct + "%"
  }
  const t1 = performance.now()
  const seconds = (t1 - t0) / 1000
  const mbps = (bytes * 8) / seconds / 1e6
  return mbps
}

function setRunning(running){
  $("#runSpeed").disabled = running
  $("#cancelSpeed").disabled = !running
}

async function runAll(){
  displayIP(await getIPDetails())
  detectNetwork()
  computeSafety()
}

function init(){
  runAll()

  $("#refreshIP").addEventListener("click", async () => {
    displayIP({ ip:"Detecting…", version:"Detecting…", city:"Detecting…", region:"Detecting…", country:"Detecting…", isp:"Detecting…", asn:"Detecting…" })
    displayIP(await getIPDetails())
  })
  $("#recheckNet").addEventListener("click", () => {
    detectNetwork()
    computeSafety()
  })
  $("#checkFirewall").addEventListener("click", async () => {
    $("#fwLevel").textContent = "…"
    $("#fwLabel").textContent = "Analysing"
    const res = await firewallProbe()
    displayFirewall(res)
  })

  $("#cancelSpeed").addEventListener("click", () => {
    testId++
    $("#dlMbps").textContent = "Cancelled"
    if(controller){ controller.abort(); controller = null }
    setRunning(false)
    $("#progressBar").style.width = "0%"
  })

  $("#runSpeed").addEventListener("click", async () => {
    const id = ++testId
    try{
      setRunning(true)
      $("#progressBar").style.width = "0%"
      controller = new AbortController()
      const p = await ping(undefined, 5, controller.signal)
      if (id !== testId) return
      $("#latency").textContent = Math.round(p.avg).toString()
      $("#jitter").textContent = Math.round(p.jitter).toString()
      const dl = await downloadSpeed(20000000) // 20 MB
      if (id !== testId) return
      $("#dlMbps").textContent = dl.toFixed(2)
    }catch(e){
      if (id !== testId) return
      $("#dlMbps").textContent = "Unavailable"
    }finally{
      if (id === testId) { setRunning(false); controller = null }
    }
  })

  window.addEventListener("online", runAll)
  window.addEventListener("offline", runAll)
}

document.addEventListener("DOMContentLoaded", init)
