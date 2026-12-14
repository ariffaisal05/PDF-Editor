import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

const KITCHEN_STAGES = [
  {
    avatar: "/avatars/avatar-3.png",
    title: "Heading to the kitchen…",
    subtitle: "Your doc is on the counter! Warming up the oven now.",
  },
  {
    avatar: "/avatars/avatar-1.png",
    title: "Prepping the ingredients…",
    subtitle: "Checking every page and lining everything up neatly.",
  },
  {
    avatar: "/avatars/avatar-2.png",
    title: "Cooking your document…",
    subtitle: "Writing dates, arranging pages, and keeping signatures crisp.",
  },
  {
    avatar: "/avatars/avatar-4.png",
    title: "Plating your PDF…",
    subtitle: "Almost ready to serve—just a few more seconds!",
  },
];

export default function ProcessingOverlay({ visible, phase = "working" }) {
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    KITCHEN_STAGES.forEach((stage) => {
      const img = new Image();
      img.src = stage.avatar;
    });
  }, []);

  useEffect(() => {
    if (!visible) return undefined;

    setStageIdx(phase === "waking" ? 0 : 1);
    const timer = setInterval(() => {
      setStageIdx((prev) => (prev + 1) % KITCHEN_STAGES.length);
    }, 5500);

    return () => clearInterval(timer);
  }, [visible, phase]);

  if (!visible) return null;

  const current = KITCHEN_STAGES[stageIdx] || KITCHEN_STAGES[0];

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-40 flex items-center justify-center bg-white/85 px-4"
    >
      <div className="w-full max-w-sm rounded-3xl border border-slate-200/90 bg-white p-7 text-center shadow-2xl">
        <div key={stageIdx} className="kitchen-stage-enter">
          <img
            src={current.avatar}
            alt=""
            className="mx-auto h-24 w-24 object-contain"
          />

          <h2 className="mt-4 inline-flex items-center justify-center gap-2 text-lg font-extrabold tracking-tight text-slate-900">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand" />
            <span>{current.title}</span>
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            {current.subtitle}
          </p>
        </div>

        <div className="mt-5 flex items-center justify-center gap-2">
          {KITCHEN_STAGES.map((_, idx) => (
            <span
              key={idx}
              className={`h-2 rounded-full transition-all duration-300 ${
                idx === stageIdx
                  ? "w-6 bg-brand"
                  : "w-2 bg-slate-200"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
