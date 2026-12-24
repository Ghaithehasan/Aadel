import type { ReactNode } from "react";
import { BrandLogo } from "../components/BrandLogo";
import { EqualsBar } from "../components/EqualsBar";
import { ILLUSTRATIVE_EXAMPLES } from "../utils/format";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-surface lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
      <main className="flex min-h-screen flex-col px-6 py-8 sm:px-12 animate-page">
        <div className="text-navy lg:hidden">
          <BrandLogo showTagline />
        </div>
        <div className="mx-auto my-auto w-full max-w-[420px] py-10">{children}</div>
      </main>

      <section
        className="hidden min-h-screen flex-col bg-navy p-12 text-white lg:flex xl:p-16"
        style={{
          backgroundImage:
            "radial-gradient(circle at 18% 20%, rgb(5 150 105 / 0.2), transparent 46%), linear-gradient(155deg, #14283F 0%, #102033 100%)",
        }}
        aria-label="عن عادل"
      >
        <div>
          <BrandLogo dark showTagline />
        </div>

        <div className="my-auto w-full max-w-lg py-12">
          <p className="mb-3 text-sm font-medium text-emerald-mist/90">مقارنة أكاديمية مبنية على الأدلة</p>
          <h2 className="mb-10 text-[34px] font-semibold leading-[1.45] text-white">
            محتواك العلمي يستحق مقارنة دقيقة وواضحة.
          </h2>

          <div
            className="space-y-6 rounded-panel border border-white/10 bg-white/[0.04] p-6"
            role="img"
            aria-label="أمثلة توضيحية على مقارنة مقررات جامعية مع مقررات جامعة دمشق"
          >
            {ILLUSTRATIVE_EXAMPLES.map((item) => (
              <div key={item.sourceCode} className="grid grid-cols-[84px_1fr_84px] items-center gap-4">
                <span className="en text-right text-sm font-semibold text-white">{item.sourceCode}</span>
                <EqualsBar pct={item.coveragePct} tone="success" label={item.targetNameAr} dark />
                <span className="text-sm font-semibold text-white">{item.targetNameAr}</span>
              </div>
            ))}
          </div>

          <p className="mt-8 max-w-md text-sm leading-7 text-white/75">
            مثال توضيحي: الشريط العلوي يمثّل ما يتطلبه المقرر المستهدف، والسفلي يمثّل ما توثّقه دراستك السابقة.
            النتيجة استرشادية، والقرار النهائي للجامعة المختصة.
          </p>
        </div>
      </section>
    </div>
  );
}
