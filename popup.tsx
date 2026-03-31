import { useEffect, useMemo, useState } from "react"
import type { BgRequest, BgResponse, DetectedField, Profile } from "~types"

const sendBg = <T extends BgResponse = BgResponse,>(req: BgRequest) =>
  new Promise<T>((resolve, reject) => {
    chrome.runtime.sendMessage(req, (resp: T) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message))
        return
      }
      resolve(resp)
    })
  })

function Popup() {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [selectedId, setSelectedId] = useState<string>("")
  const [editing, setEditing] = useState<Profile | null>(null)
  const [fields, setFields] = useState<DetectedField[]>([])

  const selected = useMemo(
    () => profiles.find((p) => p.id === selectedId) || null,
    [profiles, selectedId]
  )

  const loadProfiles = async () => {
    const resp = await sendBg<{ ok: true; profiles: Profile[] }>({ type: "getProfiles" })
    if (resp.ok) {
      setProfiles(resp.profiles)
      if (!selectedId && resp.profiles[0]) setSelectedId(resp.profiles[0].id)
    }
  }

  useEffect(() => {
    loadProfiles()
  }, [])

  const onNewProfile = () => {
    const id = `p_${Date.now()}`
    const p: Profile = { id, name: "默认配置", data: {} }
    setEditing(p)
  }

  const onEditProfile = () => {
    if (!selected) return
    setEditing({ ...selected, data: { ...selected.data } })
  }

  const onDeleteProfile = async () => {
    if (!selected) return
    const resp = await sendBg({ type: "deleteProfile", id: selected.id })
    if (resp.ok) {
      await loadProfiles()
      setSelectedId("")
    }
  }

  const onSaveProfile = async () => {
    if (!editing) return
    const resp = await sendBg({ type: "saveProfile", profile: editing })
    if (resp.ok) {
      setEditing(null)
      await loadProfiles()
      setSelectedId(editing.id)
    }
  }

  const onScan = async () => {
    const resp = await sendBg<{ ok: true; fields: DetectedField[] }>({ type: "scanActiveTab" })
    if (resp.ok) setFields(resp.fields)
  }

  const onFill = async () => {
    if (!selected) return
    const resp = await sendBg({ type: "fillActiveTab", profileId: selected.id })
    if (resp.ok) {
      // no-op
    }
  }

  const renderProfileForm = () => {
    if (!editing) return null
    const scannedKeys = Array.from(new Set(fields.map((f) => f.key)))
    const keys = scannedKeys.length ? scannedKeys : Object.keys(editing.data)
    return (
      <div style={{ borderTop: "1px solid #eee", marginTop: 8, paddingTop: 8 }}>
        <div style={{ marginBottom: 8 }}>
          <label style={{ display: "block", fontWeight: 600 }}>配置名称</label>
          <input
            style={{ width: "100%" }}
            value={editing.name}
            onChange={(e) => setEditing({ ...editing, name: e.target.value })}
          />
        </div>
        {keys.length > 0 ? (
          keys.map((key) => {
            const field = fields.find((f) => f.key === key)
            const title =
              field?.label ||
              field?.placeholder ||
              field?.name ||
              field?.id ||
              key
            return (
              <div key={key} style={{ marginBottom: 6 }}>
                <label style={{ display: "block", fontSize: 12, color: "#444" }}>{title}</label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    style={{ flex: 1 }}
                    placeholder={key}
                    value={editing.data[key] || ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        data: { ...editing.data, [key]: e.target.value }
                      })
                    }
                  />
                </div>
              </div>
            )
          })
        ) : (
          <div style={{ fontSize: 12, color: "#666", lineHeight: 1.5 }}>
            先点“扫描”获取当前页面所有输入框，再编辑要填充的值。
          </div>
        )}
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button onClick={() => setEditing(null)} style={{ flex: 1 }}>
            取消
          </button>
          <button onClick={onSaveProfile} style={{ flex: 1 }}>
            保存
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={{ padding: 16, width: 360 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <strong>表单自动填写助手</strong>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={onScan}>扫描</button>
          <button onClick={onFill} disabled={!selected}>
            填充
          </button>
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <label style={{ display: "block", fontWeight: 600 }}>选择配置</label>
        <div style={{ display: "flex", gap: 8 }}>
          <select
            style={{ flex: 1 }}
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}>
            <option value="" disabled>
              请选择
            </option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button onClick={onNewProfile}>新建</button>
          <button onClick={onEditProfile} disabled={!selected}>
            编辑
          </button>
          <button onClick={onDeleteProfile} disabled={!selected}>
            删除
          </button>
        </div>
      </div>

      {fields.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <label style={{ display: "block", fontWeight: 600 }}>当前页面识别字段</label>
          <div
            style={{
              maxHeight: 140,
              overflowY: "auto",
              border: "1px solid #eee",
              padding: 8,
              borderRadius: 4
            }}>
            {fields.map((f, i) => (
              <div
                key={i}
                style={{
                  display: "grid",
                  gridTemplateColumns: "110px 1fr",
                  fontSize: 12,
                  marginBottom: 6
                }}>
                <div style={{ color: "#666" }}>
                  {f.elementKind}
                  {f.inputType ? `:${f.inputType}` : ""}
                </div>
                <div style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                  {(f.label || f.placeholder || f.name || f.id || f.selector) + ` (${f.key})`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {renderProfileForm()}
    </div>
  )
}

export default Popup
