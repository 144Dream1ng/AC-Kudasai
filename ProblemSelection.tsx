import { useState } from "react";
import { stageLabel } from "./stageLabels";

export type Selection = {
  enabled: number[];
  problems: { id: number; title: string }[];
};

export default function ProblemSelection({ selection, connected, apply }: {
  selection: Selection;
  connected: boolean;
  apply: (ids: number[]) => Promise<string>;
}) {
  const { enabled, problems } = selection;
  const [checked, setChecked] = useState(enabled);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const changed = checked.join() !== enabled.join();
  const ids = problems.map(p => p.id);

  async function save() {
    setSaving(true);
    setError("");
    try {
      setError(await apply(checked));
    } catch {
      setError("저장 결과를 확인할 수 없어요. 연결을 확인하세요.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="problem-picker" aria-label="수업 문제 선택">
      <div className="row">
        <h3>수업 문제 선택</h3>
        <span className="spacer" />
        <button disabled={saving} onClick={() => setChecked(ids)}>전체 선택</button>
        <button disabled={saving} onClick={() => setChecked([])}>전체 해제</button>
      </div>
      <p>선택한 문제만 번호순으로 열려요. 제외한 문제의 초안과 점수는 보관하고, 다시 켜면 성적에 반영해요.</p>
      <div className="problem-options">
        {problems.map(({ id, title }) => (
          <label key={id}>
            <input type="checkbox" checked={checked.includes(id)} disabled={saving}
              onChange={e => setChecked(ids.filter(n => n === id ? e.target.checked : checked.includes(n)))} />
            <b>{stageLabel(id)}</b>
            <span>{title}</span>
          </label>
        ))}
      </div>
      <div className="row">
        <strong aria-live="polite">{checked.length}문제 · {checked.length * 100}점</strong>
        <span className="spacer" />
        <button disabled={!changed || saving} onClick={() => setChecked(enabled)}>되돌리기</button>
        <button className="primary" disabled={!changed || saving || !connected} onClick={save}>
          {saving ? "저장 중…" : "선택 적용"}
        </button>
      </div>
      <p role="status">{!checked.length ? "모두 해제하면 학생에게 대기 화면이 표시돼요." :
        changed ? "적용 즉시 학생 화면이 바뀌고, 닫히는 문제의 채점은 중단돼요." : "현재 수업에 적용된 문제예요."}</p>
      {error && <p role="alert" className="bad">{error}</p>}
    </section>
  );
}
