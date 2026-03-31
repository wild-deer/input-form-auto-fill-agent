export type FieldKey = string

export type ElementKind = "input" | "textarea" | "select" | "contenteditable"

export type DetectedField = {
  key: FieldKey
  selector: string
  name?: string
  id?: string
  label?: string
  placeholder?: string
  elementKind: ElementKind
  inputType?: string
  autocomplete?: string
}

export type Profile = {
  id: string
  name: string
  data: Record<FieldKey, string>
}

export type BgRequest =
  | { type: "getProfiles" }
  | { type: "saveProfile"; profile: Profile }
  | { type: "deleteProfile"; id: string }
  | { type: "scanActiveTab" }
  | { type: "fillActiveTab"; profileId: string }

export type BgResponse =
  | { ok: true; profiles: Profile[] }
  | { ok: true; fields: DetectedField[] }
  | { ok: true }
  | { ok: false; error: string }

export type ContentRequest =
  | { type: "scan" }
  | { type: "fill"; data: Record<FieldKey, string> }

export type ContentResponse =
  | { ok: true; fields: DetectedField[] }
  | { ok: true }
  | { ok: false; error: string }
