import { useEffect, useState } from "react";
import { useDemoI18n } from "../i18n";

// 顶栏「指南」：与正式版同一套 .guide-* / .auth-brand 结构，分两页展示
export default function GuideModal({ onClose }: { onClose: () => void }) {
  const { d } = useDemoI18n();
  const [page, setPage] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={d.guideAria}
      className="onboarding-overlay"
      onClick={onClose}
    >
      <div className="guide-card" onClick={(e) => e.stopPropagation()}>
        <button className="guide-close" aria-label={d.guideClose} onClick={onClose}>
          ×
        </button>
        <aside className="auth-brand">
          <span className="kicker">{d.guideKicker}</span>

          <div className="guide-body">
            {page === 0 ? (
            <>
              <h1>{d.guideStartTitle}</h1>
              <p className="lead">{d.guideStartLead}</p>
              <ol className="auth-steps">
                {d.guideSteps.map((step, i) => (
                  <li key={step.title}>
                    <b>{i + 1}</b>
                    <span>
                      <span className="guide-step-title">{step.title}</span>
                      <span className="guide-step-text">{step.text}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </>
          ) : page === 1 ? (
            <>
              <h1>{d.guideReaderTitle}</h1>
              <p className="lead">{d.guideReaderLead}</p>
              <div className="guide-reader plain">
                <ul>
                  {d.guideReaderTips.map((item) => (
                    <li key={item.label}>
                      <span>
                        <b>{item.label}</b>
                        {item.text}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          ) : (
            <>
              <h1>{d.guideDiffTitle}</h1>
              <p className="lead">{d.guideDiffLead}</p>
              <div className="guide-reader plain">
                <ul>
                  {d.guideDiffItems.map((item) => (
                    <li key={item.label}>
                      <span>
                        <b>{item.label}</b>
                        {item.text}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <a
                className="guide-diff-link"
                href="https://github.com/kaili-works/folio-thread"
                target="_blank"
                rel="noreferrer"
              >
                {d.guideDiffCta}
              </a>
            </>
          )}
          </div>

          <div className="guide-pager">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1) as 0 | 1 | 2)}
              disabled={page === 0}
            >
              {d.guidePrev}
            </button>
            <span className="guide-pager-dots" aria-hidden="true">
              <i className={page === 0 ? "on" : ""} />
              <i className={page === 1 ? "on" : ""} />
              <i className={page === 2 ? "on" : ""} />
            </span>
            {page === 0 ? (
              <button type="button" className="primary" onClick={() => setPage(1)}>
                {d.guideReaderTab}
              </button>
            ) : page === 1 ? (
              <button type="button" className="primary" onClick={() => setPage(2)}>
                {d.guideDiffTab}
              </button>
            ) : (
              <button type="button" className="primary" onClick={onClose}>
                {d.guideFinish}
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
