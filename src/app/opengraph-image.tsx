import { ImageResponse } from "next/og";

export const alt = "2k31FOC — University of Ibadan Faculty of Computing (Class of 2K31)";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(135deg, #060911 0%, #0f172a 55%, #111827 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        {/* Top Badge Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "16px",
            }}
          >
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "16px",
                background: "#fbbf24",
                color: "#090d16",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "26px",
                fontWeight: 900,
              }}
            >
              UI
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "20px", fontWeight: 800, color: "#fbbf24" }}>
                UNIVERSITY OF IBADAN
              </span>
              <span style={{ fontSize: "16px", color: "#94a3b8" }}>
                Faculty of Computing · Class of 2K31
              </span>
            </div>
          </div>

          <div
            style={{
              padding: "10px 18px",
              borderRadius: "999px",
              background: "rgba(251, 191, 36, 0.14)",
              border: "1px solid rgba(251, 191, 36, 0.35)",
              color: "#fcd34d",
              fontSize: "16px",
              fontWeight: 700,
            }}
          >
            CSC · SEN · CYB · DSC · ICT
          </div>
        </div>

        {/* Center Hero */}
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              fontSize: "86px",
              fontWeight: 900,
              letterSpacing: "-2.5px",
            }}
          >
            <span style={{ color: "#ffffff" }}>2k31</span>
            <span style={{ color: "#fbbf24" }}>FOC</span>
          </div>
          <div
            style={{
              fontSize: "28px",
              color: "#cbd5e1",
              lineHeight: 1.35,
              maxWidth: "940px",
            }}
          >
            Live Lecture Timetable, 100L Study Library, Tasks, Push Alerts &amp; Anonymous OpenDesk.
          </div>
        </div>

        {/* Bottom Feature Pills */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", gap: "12px" }}>
            {["Live Schedule", "390+ 100L PDFs", "Instant Alerts", "OpenDesk"].map(
              (label) => (
                <div
                  key={label}
                  style={{
                    padding: "10px 18px",
                    borderRadius: "14px",
                    background: "rgba(255, 255, 255, 0.06)",
                    border: "1px solid rgba(255, 255, 255, 0.12)",
                    fontSize: "18px",
                    fontWeight: 700,
                    color: "#f8fafc",
                  }}
                >
                  {label}
                </div>
              )
            )}
          </div>
          <span style={{ fontSize: "18px", color: "#94a3b8", fontWeight: 600 }}>
            2k31foc.alliancedev.online
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
