"use client";

import { AlertTriangle, CheckCircle2, Terminal } from "lucide-react";

export function FirebaseSetupBanner() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="rounded-2xl border-2 border-amber-400 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-amber-100 p-2 text-amber-800">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Connect Firebase to Go Live
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              CS 100L Tracker is ready, but your Firebase environment keys in{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-900">
                .env.local
              </code>{" "}
              are not set yet.
            </p>
          </div>
        </div>

        <ol className="mt-5 space-y-3 text-sm text-slate-700">
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <span>
              Create a free <strong>Firebase Spark</strong> project, enable{" "}
              <strong>Cloud Firestore</strong>, and enable{" "}
              <strong>Authentication → Email/Password</strong>.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <span>
              Copy{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                .env.example
              </code>{" "}
              to{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                .env.local
              </code>{" "}
              and fill in your Web App keys + Service Account JSON +{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                BOOTSTRAP_LEAD_REP_EMAIL
              </code>
              .
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <span>
              Generate Web Push VAPID keys once with{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                npx web-push generate-vapid-keys
              </code>{" "}
              and paste them into{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                .env.local
              </code>
              .
            </span>
          </li>
        </ol>

        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          Once configured, restart the dev server, open{" "}
          <strong className="text-slate-900">/rep</strong>, sign in with your Lead
          Rep email, and click{" "}
          <strong className="text-slate-900">Load Sample UI 100L Data</strong>.
        </div>
      </div>
    </div>
  );
}
