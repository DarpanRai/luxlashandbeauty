import { useMemo, useState } from "react";
import { Megaphone, Search, Send, MessageCircle, Trash2 } from "lucide-react";
import { generateId } from "../../utils/id.js";
import { phoneKey, whatsappNumber } from "../../utils/phone.js";
import { formatDisplayDate } from "../../utils/date.js";
import ConfirmDialog from "../common/ConfirmDialog.jsx";
import { useToast } from "../../context/ToastContext.jsx";

const CATEGORY_LABEL = { makeup: "Makeup", luxlash: "LuxLash" };

// One message to many customers across Makeup and LuxLash. WhatsApp links can only be
// opened one at a time (browsers block a burst of popups), so each recipient gets its own
// Send click — every click is logged, which is the audit trail. Customers are merged by
// phone number first, so someone with five appointments (or in both categories) gets one
// message, not five.
export default function BroadcastPage({ customers, log, setLog, role }) {
  // Anyone can send and read the log; only the owner can erase it.
  const canDelete = role !== "staff";
  const [deleteTarget, setDeleteTarget] = useState(null); // a log id, or "all"
  // The draft survives a refresh, so the "Sent" marks (which depend on the message text)
  // come back with it instead of everyone looking unsent again.
  const [message, setMessageState] = useState(() => {
    try { return sessionStorage.getItem("broadcast:draft") || ""; } catch { return ""; }
  });
  const setMessage = (value) => {
    setMessageState(value);
    try { sessionStorage.setItem("broadcast:draft", value); } catch { /* draft just won't persist */ }
  };
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [excluded, setExcluded] = useState(() => new Set());
  const [tab, setTab] = useState("send");
  const [logQuery, setLogQuery] = useState("");
  const notify = useToast();

  const { recipients, noPhone, duplicates } = useMemo(() => {
    const byKey = new Map();
    let noPhoneCount = 0;
    let dupCount = 0;
    const sorted = [...customers].sort((a, b) => (b.appointmentDate || "").localeCompare(a.appointmentDate || ""));
    for (const c of sorted) {
      if (category !== "all" && c.category !== category) continue;
      if (status !== "all" && c.status !== status) continue;
      const key = phoneKey(c.phone);
      if (!key) { noPhoneCount += 1; continue; }
      const existing = byKey.get(key);
      if (existing) {
        dupCount += 1;
        if (!existing.categories.includes(c.category)) existing.categories.push(c.category);
        continue;
      }
      byKey.set(key, { key, name: c.name, phone: c.phone, categories: [c.category] });
    }
    return { recipients: [...byKey.values()], noPhone: noPhoneCount, duplicates: dupCount };
  }, [customers, category, status]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return recipients;
    return recipients.filter((r) => r.name.toLowerCase().includes(q) || r.phone.includes(q));
  }, [recipients, query]);

  // "Sent" comes from the saved log, not from this page's memory: someone counts as
  // messaged if the log already has this exact message going to their number.
  const sentKeys = useMemo(() => {
    const template = message.trim();
    if (!template) return new Set();
    return new Set(log.filter((l) => l.template === template).map((l) => l.key));
  }, [log, message]);
  const selected = visible.filter((r) => !excluded.has(r.key));
  const pending = selected.filter((r) => !sentKeys.has(r.key));
  const canSend = message.trim().length > 0;

  const toggle = (key) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const send = (r) => {
    if (!canSend) return;
    const text = message.trim().replace(/\{name\}/gi, r.name.split(" ")[0] || r.name);
    window.open(`https://wa.me/${whatsappNumber(r.phone)}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    setLog([
      ...log,
      { id: generateId(), template: message.trim(), key: r.key, name: r.name, phone: r.phone, categories: r.categories, message: text, sentAt: new Date().toISOString() },
    ]);
  };

  const sendNext = () => {
    if (pending[0]) send(pending[0]);
    else notify("Everyone selected has been messaged");
  };

  const confirmDelete = () => {
    if (!canDelete) return;
    if (deleteTarget === "all") {
      setLog([]);
      notify("Sent log cleared", "danger");
    } else {
      setLog(log.filter((l) => l.id !== deleteTarget));
      notify("Log entry deleted", "danger");
    }
    setDeleteTarget(null);
  };

  const sortedLog = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    const sorted = [...log].sort((a, b) => b.sentAt.localeCompare(a.sentAt));
    if (!q) return sorted;
    return sorted.filter((l) => `${l.name} ${l.phone} ${l.message}`.toLowerCase().includes(q));
  }, [log, logQuery]);

  return (
    <div className="view">
      <div className="view-header view-header--sticky">
        <div>
          <h1 className="page-title" style={{ color: "var(--primary)" }}>Broadcast</h1>
          <p className="page-sub">Send one WhatsApp message to Makeup and LuxLash customers</p>
        </div>
        <div className="sub-tabs">
          <button className={`sub-tab ${tab === "send" ? "active" : ""}`} onClick={() => setTab("send")}><Megaphone size={15} /> Send</button>
          <button className={`sub-tab ${tab === "log" ? "active" : ""}`} onClick={() => setTab("log")}><MessageCircle size={15} /> Sent log ({log.length})</button>
        </div>
      </div>

      {tab === "send" ? (
        <>
          <div className="panel">
            <label className="field">
              <span className="label">Message <span className="label-hint">(use {"{name}"} for the customer's first name)</span></span>
              <textarea className="input" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Hi {name}, we have a special offer this week…" />
            </label>
          </div>

          <div className="view-header" style={{ marginTop: 0, marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
            <div className="search-row" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
              <Search size={16} className="search-icon" />
              <input className="search-input" placeholder="Search by name or number" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <select className="input month-select" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">Makeup + LuxLash</option>
              <option value="makeup">Makeup only</option>
              <option value="luxlash">LuxLash only</option>
            </select>
            <select className="input month-select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">Any status</option>
              <option value="upcoming">Upcoming</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="record-count-bar">
            {recipients.length} unique number{recipients.length === 1 ? "" : "s"}
            {duplicates > 0 && ` · ${duplicates} repeat${duplicates === 1 ? "" : "s"} merged`}
            {noPhone > 0 && ` · ${noPhone} skipped (no valid number)`}
            {` · ${selected.length} selected · ${pending.length} left to send`}
          </div>

          {visible.length === 0 ? (
            <div className="empty-state">
              <Megaphone size={28} />
              <div className="empty-title">No customers match</div>
              <div className="empty-sub">Change the filters above to pick who gets the message.</div>
            </div>
          ) : (
            <>
              <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
                <button className="btn btn-primary" style={{ background: "var(--whatsapp)" }} disabled={!canSend || pending.length === 0} onClick={sendNext}>
                  <Send size={15} /> Send to next ({pending.length})
                </button>
                <button className="btn btn-ghost" onClick={() => setExcluded(new Set())}>Select all</button>
                <button className="btn btn-ghost" onClick={() => setExcluded(new Set(visible.map((r) => r.key)))}>Select none</button>
              </div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th></th><th>Name</th><th>Number</th><th>Category</th><th></th></tr></thead>
                  <tbody>
                    {visible.map((r) => {
                      const sent = sentKeys.has(r.key);
                      return (
                        <tr key={r.key} style={sent ? { opacity: 0.6 } : undefined}>
                          <td><input type="checkbox" checked={!excluded.has(r.key)} onChange={() => toggle(r.key)} /></td>
                          <td>{r.name}</td>
                          <td>{r.phone}</td>
                          <td>{r.categories.map((c) => CATEGORY_LABEL[c] || c).join(" + ")}</td>
                          <td>
                            {sent ? (
                              <span className="chip" style={{ background: "#E1EEE7", color: "#276148" }}>Sent</span>
                            ) : (
                              <button className="btn btn-ghost" style={{ padding: "5px 10px" }} disabled={!canSend} onClick={() => send(r)}>Send</button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      ) : log.length === 0 ? (
        <div className="empty-state">
          <MessageCircle size={28} />
          <div className="empty-title">Nothing sent yet</div>
          <div className="empty-sub">Every message opened from the Send tab is recorded here.</div>
        </div>
      ) : (
        <>
        <div className="view-header" style={{ marginTop: 0, marginBottom: 14, gap: 8 }}>
          <div className="search-row" style={{ flex: 1, marginBottom: 0 }}>
            <Search size={16} className="search-icon" />
            <input className="search-input" placeholder="Search by name, number or message" value={logQuery} onChange={(e) => setLogQuery(e.target.value)} />
          </div>
          {canDelete && (
            <button className="btn btn-ghost" style={{ color: "var(--danger)" }} onClick={() => setDeleteTarget("all")}>
              <Trash2 size={15} /> Delete all ({log.length})
            </button>
          )}
        </div>
        {sortedLog.length === 0 ? (
          <div className="empty-state">
            <Search size={28} />
            <div className="empty-title">No matches</div>
            <div className="empty-sub">Nothing in the log matches "{logQuery}".</div>
          </div>
        ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>When</th><th>Name</th><th>Number</th><th>Category</th><th>Message</th>{canDelete && <th></th>}</tr></thead>
            <tbody>
              {sortedLog.map((l) => (
                <tr key={l.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{formatDisplayDate(l.sentAt.slice(0, 10))} {new Date(l.sentAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td>
                  <td>{l.name}</td>
                  <td>{l.phone}</td>
                  <td>{(l.categories || []).map((c) => CATEGORY_LABEL[c] || c).join(" + ")}</td>
                  <td style={{ maxWidth: 280, whiteSpace: "normal" }}>{l.message}</td>
                  {canDelete && (
                    <td><button className="icon-btn danger" title="Delete entry" onClick={() => setDeleteTarget(l.id)}><Trash2 size={14} /></button></td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        </>
      )}

      {deleteTarget && canDelete && (
        <ConfirmDialog
          title={deleteTarget === "all" ? "Delete the whole sent log?" : "Delete this log entry?"}
          message={deleteTarget === "all" ? `This permanently removes all ${log.length} entries. This can't be undone.` : "This permanently removes this entry from the audit log. This can't be undone."}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  );
}
