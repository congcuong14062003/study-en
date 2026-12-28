"use client";

import { ArrowRight, Check, Globe2, Loader2 } from "lucide-react";
import { useData } from "@/hooks/use-data";
import { DEFAULT_LEARNING_LANGUAGE, learningLanguages } from "@/lib/languages";
import type { LearningOverview } from "@/services/learning-overview";
import { useLanguageSelection } from "@/components/learning/language-switcher";

export function LanguageHub({ signedIn }: { signedIn: boolean }) {
  const { language, busy, change } = useLanguageSelection();
  const { data, error } = useData<LearningOverview>(signedIn ? "/learning-language" : null);
  return (
    <section className="language-hub" aria-label="Ngôn ngữ của bạn" aria-busy={busy}>
      <div className="language-hub-heading"><span><Globe2 size={19} /> THẾ GIỚI NGÔN NGỮ</span>
        <p>Một tài khoản. Nhiều hành trình. Học theo nhịp của bạn.</p></div>
      <div className="language-hub-grid">
        {Object.entries(learningLanguages).map(([code, item]) => {
          const selected = code === language;
          const stats = data?.find((row) => row.language === code);
          return (
            <button key={code} type="button" className={`language-tile ${item.color} ${selected ? "selected" : ""}`}
              aria-pressed={selected} disabled={busy || (!signedIn && !selected)}
              onClick={() => void change(code as typeof language, "catalog")}>
              <span className="language-emblem" aria-hidden="true">{item.symbol}</span>
              <span className="language-tile-copy"><strong>{item.name}</strong><small>{item.native}{code === DEFAULT_LEARNING_LANGUAGE ? " · Mặc định" : ""}</small>
                <span>{item.description}</span>
                {stats && <small>{stats.courses ? `${stats.courses} khóa · ${stats.lessons} bài · Đã xong ${stats.completed} bài` : "Chưa có khóa học · Có thể chọn để luyện cùng AI Tutor"}</small>}
              </span>
              <span className="language-tile-action">{busy ? <Loader2 className="spin" size={18} /> : selected ? <Check size={20} /> : <ArrowRight size={20} />}</span>
            </button>
          );
        })}
      </div>
      <p className="field-help">{!signedIn ? "Đăng nhập để chọn ngôn ngữ và lưu tiến độ học." : error ? "Chưa tải được thống kê. Bạn vẫn có thể chuyển ngôn ngữ." : busy ? "Đang mở hành trình của bạn…" : "Chuyển ngôn ngữ bất cứ lúc nào. Tiến độ bài học của từng ngôn ngữ được giữ riêng."}</p>
    </section>
  );
}
