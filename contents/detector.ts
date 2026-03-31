import type { PlasmoCSConfig } from "plasmo"
import type {
  ContentRequest,
  ContentResponse,
  DetectedField,
  ElementKind
} from "~types"

export const config: PlasmoCSConfig = {
  matches: ["<all_urls>"],
  run_at: "document_end",
  all_frames: true
}

const qsa = (sel: string, root: ParentNode | ShadowRoot = document) =>
  Array.from(root.querySelectorAll<HTMLElement>(sel))

const getLabelFor = (el: HTMLElement) => {
  const id = (el as HTMLInputElement).id
  let label = ""
  if (id) {
    const forLabel = document.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(id)}"]`)
    if (forLabel) label = forLabel.innerText.trim()
  }
  if (!label) {
    const parentLabel = el.closest("label")
    if (parentLabel) label = parentLabel.innerText.trim()
  }
  if (!label) {
    const aria = el.getAttribute("aria-label") || ""
    label = aria.trim()
  }
  return label || undefined
}

const toSelector = (el: Element): string => {
  if (el.id) return `#${CSS.escape(el.id)}`
  const parts: string[] = []
  let cur: Element | null = el
  while (cur && parts.length < 5) {
    const name = cur.nodeName.toLowerCase()
    let sel = name
    if ((cur as HTMLElement).classList.length) {
      const cls = Array.from((cur as HTMLElement).classList)
        .slice(0, 2)
        .map((c) => `.${CSS.escape(c)}`)
        .join("")
      sel += cls
    }
    const parent = cur.parentElement
    if (parent) {
      const idx = Array.from(parent.children).indexOf(cur) + 1
      sel += `:nth-child(${idx})`
    }
    parts.unshift(sel)
    cur = parent
  }
  return parts.join(" > ")
}

const computeKey = (
  kind: ElementKind,
  el: HTMLElement,
  label: string | undefined,
  selector: string
) => {
  const name = (el.getAttribute("name") || "").trim()
  const id = (el.getAttribute("id") || "").trim()
  const placeholder = (el.getAttribute("placeholder") || "").trim()
  const autocomplete = (el.getAttribute("autocomplete") || "").trim()

  if (name) return `${kind}:name:${name}`
  if (id) return `${kind}:id:${id}`
  if (autocomplete) return `${kind}:ac:${autocomplete}`
  if (label) return `${kind}:label:${label}`
  if (placeholder) return `${kind}:ph:${placeholder}`
  return `${kind}:sel:${selector}`
}

const collectFieldsFromRoot = (root: ParentNode | ShadowRoot): DetectedField[] => {
  const inputs = qsa('input:not([type="hidden"]):not([type="submit"])', root)
  const textareas = qsa("textarea", root)
  const selects = qsa("select", root)
  const editables = qsa(
    [
      '[contenteditable="true"]',
      '[contenteditable="plaintext-only"]',
      '[role="textbox"]',
      '[role="combobox"]'
    ].join(","),
    root
  ).filter((el) => el.tagName.toLowerCase() !== "textarea" && el.tagName.toLowerCase() !== "input")

  const all = [...inputs, ...textareas, ...selects, ...editables]

  const fields: DetectedField[] = []
  for (const el of all) {
    const tag = el.tagName.toLowerCase()
    const kind: ElementKind =
      tag === "input" || tag === "textarea" || tag === "select" ? (tag as ElementKind) : "contenteditable"
    const label = getLabelFor(el as HTMLElement)
    const selector = toSelector(el)
    fields.push({
      key: computeKey(kind, el as HTMLElement, label, selector),
      selector,
      name: el.getAttribute("name") || undefined,
      id: el.getAttribute("id") || undefined,
      label,
      placeholder: el.getAttribute("placeholder") || undefined,
      elementKind: kind,
      inputType:
        kind === "input" ? ((el as HTMLInputElement).getAttribute("type") || "text") : undefined,
      autocomplete: el.getAttribute("autocomplete") || undefined
    })
  }
  return fields
}

const collectFields = (): DetectedField[] => {
  const visitedRoots = new Set<ParentNode | ShadowRoot>()
  const visitedElements = new Set<HTMLElement>()
  const fields: DetectedField[] = []

  const walkRoot = (root: ParentNode | ShadowRoot) => {
    if (visitedRoots.has(root)) return
    visitedRoots.add(root)
    for (const f of collectFieldsFromRoot(root)) {
      if (!fields.some((x) => x.key === f.key && x.selector === f.selector)) fields.push(f)
    }

    const nodes = qsa("*", root)
    for (const el of nodes) {
      if (visitedElements.has(el)) continue
      visitedElements.add(el)
      const sr = (el as any).shadowRoot as ShadowRoot | undefined
      if (sr) walkRoot(sr)
    }
  }

  walkRoot(document)
  return fields
}

const setValue = (
  el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | HTMLElement,
  v: string
) => {
  const tag = el.tagName.toLowerCase()
  if (tag === "select") {
    const sel = el as HTMLSelectElement
    const option = Array.from(sel.options).find(
      (o) => o.textContent?.trim().toLowerCase() === v.trim().toLowerCase() || o.value === v
    )
    if (option) sel.value = option.value
    else sel.value = v
    sel.dispatchEvent(new Event("input", { bubbles: true }))
    sel.dispatchEvent(new Event("change", { bubbles: true }))
    return
  }
  const isTruthy = (s: string) => /^(1|true|yes|on)$/i.test(s.trim())
  if (tag === "input") {
    const input = el as HTMLInputElement
    const type = (input.getAttribute("type") || "text").toLowerCase()
    if (type === "file") return
    if (type === "checkbox") {
      input.checked = isTruthy(v) || v === input.value
      input.dispatchEvent(new Event("input", { bubbles: true }))
      input.dispatchEvent(new Event("change", { bubbles: true }))
      return
    }
    if (type === "radio") {
      const name = input.name
      if (name) {
        const radios = Array.from(
          document.querySelectorAll<HTMLInputElement>(
            `input[type="radio"][name="${CSS.escape(name)}"]`
          )
        )
        const target = radios.find((r) => r.value === v) || radios[0]
        if (target) {
          target.checked = true
          target.dispatchEvent(new Event("input", { bubbles: true }))
          target.dispatchEvent(new Event("change", { bubbles: true }))
        }
        return
      }
      input.checked = true
      input.dispatchEvent(new Event("input", { bubbles: true }))
      input.dispatchEvent(new Event("change", { bubbles: true }))
      return
    }
    input.value = v
    input.dispatchEvent(new Event("input", { bubbles: true }))
    input.dispatchEvent(new Event("change", { bubbles: true }))
    return
  }
  if (tag === "textarea") {
    ;(el as HTMLTextAreaElement).value = v
    el.dispatchEvent(new Event("input", { bubbles: true }))
    el.dispatchEvent(new Event("change", { bubbles: true }))
    return
  }
  const editable = el as HTMLElement
  if (editable.isContentEditable || editable.getAttribute("role") === "textbox") {
    editable.textContent = v
    editable.dispatchEvent(new Event("input", { bubbles: true }))
    editable.dispatchEvent(new Event("change", { bubbles: true }))
  }
}

const findElementForField = (f: DetectedField): HTMLElement | null => {
  const direct = document.querySelector<HTMLElement>(f.selector)
  if (direct) return direct
  if (f.id) {
    const byId = document.getElementById(f.id)
    if (byId) return byId as HTMLElement
  }
  if (f.name) {
    const byName = document.querySelector<HTMLElement>(`*[name="${CSS.escape(f.name)}"]`)
    if (byName) return byName
  }
  return null
}

const applyFill = (data: Record<string, string>) => {
  const fields = collectFields()
  for (const f of fields) {
    const v = data[f.key]
    if (!v) continue
    const el = findElementForField(f)
    if (!el) continue
    if (f.elementKind === "input" || f.elementKind === "textarea") {
      setValue(el as HTMLInputElement | HTMLTextAreaElement, v)
    } else if (f.elementKind === "select") {
      setValue(el as HTMLSelectElement, v)
    } else if (f.elementKind === "contenteditable") {
      setValue(el, v)
    }
  }
}

chrome.runtime.onMessage.addListener(
  (req: ContentRequest, _sender, sendResponse: (res: ContentResponse) => void) => {
    try {
      if (req.type === "scan") {
        const fields = collectFields()
        sendResponse({ ok: true, fields })
        return
      }
      if (req.type === "fill") {
        applyFill(req.data || {})
        sendResponse({ ok: true })
        return
      }
    } catch (e: any) {
      sendResponse({ ok: false, error: String(e?.message || e) })
    }
  }
)
