import { Sparkles } from "lucide-react";

export interface UnlockedBadgeNotice {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
}

export function BadgeModal({
  badges,
  onClose,
}: {
  badges: UnlockedBadgeNotice[];
  onClose: () => void;
}) {
  if (badges.length === 0) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="New Badges Earned">
      <div className="modal-card" style={{ textAlign: "center" }}>
        <div
          style={{
            display: "inline-flex",
            padding: "0.45rem 0.9rem",
            borderRadius: "999px",
            background: "#eef2ff",
            color: "#4338ca",
            fontWeight: 800,
            marginBottom: "0.75rem",
            gap: "0.35rem",
            alignItems: "center",
          }}
        >
          <Sparkles size={16} /> Achievement Unlocked!
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem", margin: "0.75rem 0 1.25rem" }}>
          {badges.map((b) => (
            <div
              key={b.id}
              style={{
                background: "#fffbeb",
                border: "2px solid #fcd34d",
                borderRadius: "16px",
                padding: "1rem",
              }}
            >
              <div style={{ fontSize: "2.4rem", lineHeight: 1.1 }}>{b.icon}</div>
              <h3 style={{ margin: "0.4rem 0 0.25rem" }}>{b.title}</h3>
              <p style={{ margin: 0, color: "#64748b", fontSize: "0.92rem" }}>{b.description}</p>
            </div>
          ))}
        </div>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Awesome! Keep Learning
        </button>
      </div>
    </div>
  );
}

