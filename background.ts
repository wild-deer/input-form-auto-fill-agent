import type { BgRequest, BgResponse, ContentRequest, DetectedField, Profile } from "~types"

const STORAGE_KEY = "profiles"

const getAllProfiles = async (): Promise<Profile[]> => {
  const res = await chrome.storage.sync.get([STORAGE_KEY])
  return (res[STORAGE_KEY] as Profile[]) || []
}

const saveProfile = async (p: Profile) => {
  const current = await getAllProfiles()
  const idx = current.findIndex((x) => x.id === p.id)
  if (idx >= 0) current[idx] = p
  else current.push(p)
  await chrome.storage.sync.set({ [STORAGE_KEY]: current })
}

const deleteProfile = async (id: string) => {
  const current = await getAllProfiles()
  const next = current.filter((x) => x.id !== id)
  await chrome.storage.sync.set({ [STORAGE_KEY]: next })
}

const getActiveTabId = async (): Promise<number | undefined> => {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true })
  const tab = tabs[0]
  return tab?.id
}

const tryEnsureContentScript = async (tabId: number) => {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["contents/detector.js"]
    })
  } catch {
    // Ignore. Plasmo normally registers content scripts automatically.
  }
}

const sendToActiveContent = async <T = any>(req: ContentRequest): Promise<T> => {
  const tabId = await getActiveTabId()
  if (!tabId) throw new Error("找不到活动标签页")
  // Ensure content script is ready—best-effort ping
  try {
    const resp = await chrome.tabs.sendMessage(tabId, req)
    return resp as T
  } catch (e) {
    await tryEnsureContentScript(tabId)
    const resp = await chrome.tabs.sendMessage(tabId, req)
    return resp as T
  }
}

const sendToAllFrames = async <T = any>(tabId: number, req: ContentRequest): Promise<T[]> => {
  let frameIds: number[] = [0]
  try {
    const frames = await chrome.webNavigation.getAllFrames({ tabId })
    frameIds = Array.from(new Set(frames.map((f) => f.frameId)))
  } catch {
    frameIds = [0]
  }

  const results: T[] = []
  for (const frameId of frameIds) {
    try {
      const resp = await chrome.tabs.sendMessage(tabId, req, { frameId })
      results.push(resp as T)
    } catch {
      // ignore per-frame failure
    }
  }
  return results
}

chrome.runtime.onMessage.addListener(
  (req: BgRequest, _sender, sendResponse: (res: BgResponse) => void) => {
    ;(async () => {
      try {
        if (req.type === "getProfiles") {
          const profiles = await getAllProfiles()
          sendResponse({ ok: true, profiles })
          return
        }
        if (req.type === "saveProfile") {
          await saveProfile(req.profile)
          sendResponse({ ok: true })
          return
        }
        if (req.type === "deleteProfile") {
          await deleteProfile(req.id)
          sendResponse({ ok: true })
          return
        }
        if (req.type === "scanActiveTab") {
          const tabId = await getActiveTabId()
          if (!tabId) throw new Error("找不到活动标签页")
          await tryEnsureContentScript(tabId)
          const resps = await sendToAllFrames<{ ok: true; fields: DetectedField[] }>(tabId, {
            type: "scan"
          })
          const merged: DetectedField[] = []
          for (const r of resps) {
            for (const f of r.fields) {
              if (!merged.some((x) => x.key === f.key && x.selector === f.selector)) merged.push(f)
            }
          }
          sendResponse({ ok: true, fields: merged })
          return
        }
        if (req.type === "fillActiveTab") {
          const profiles = await getAllProfiles()
          const p = profiles.find((x) => x.id === req.profileId)
          if (!p) {
            sendResponse({ ok: false, error: "未找到该配置" })
            return
          }
          const tabId = await getActiveTabId()
          if (!tabId) throw new Error("找不到活动标签页")
          await tryEnsureContentScript(tabId)
          await sendToAllFrames(tabId, { type: "fill", data: p.data })
          sendResponse({ ok: true })
          return
        }
        sendResponse({ ok: false, error: "未知请求" })
      } catch (e: any) {
        sendResponse({ ok: false, error: String(e?.message || e) })
      }
    })()
    return true
  }
)
