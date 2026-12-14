import { useEffect, useState } from "react";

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
    if (!visible) return undefined;

    setStageIdx(phase === "waking" ? 0 : 1);
    const timer = setInterval(() => {
      setStageIdx((prev) => (prev < 3 ? prev + 1 : 2));
    }, 6500);

    return () => clearInterval(timer);
  }, [visible, phase]);

  if (!visible) return null;

  const current = KITCHEN_STAGES[stageIdx] || KITCHEN_STAGES[0];

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-40 flex items-center justify-center bg-white/75 px-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-sm rounded-3xl border border-slate-200/90 bg-white/95 p-7 text-center shadow-2xl">
        <img
          src={current.avatar}
          alt=""
          className="mx-auto h-24 w-24 object-contain"
        />

        <h2 className="mt-4 text-lg font-extrabold tracking-tight text-slate-900">
          {current.title}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
          {current.subtitle}
        </p>

        <div className="mt-5 flex items-center justify-center gap-2">
          {KITCHEN_STAGES.map((_, idx) => (
            <span
              key={idx}
              className={`h-2 rounded-full transition-all duration-300 ${
                idx === stageIdx
                  ? "w-6 bg-brand"
                  : idx < stageIdx
                    ? "w-2 bg-brand/40"
                    : "w-2 bg-slate-200"
              }`}
            />
          ))}
        </div>

        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-brand/80" />
        </div>
      </div>
    </div>
  );
}
