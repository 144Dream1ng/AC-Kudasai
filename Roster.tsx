import { useState, useEffect } from "react";
import { Plus, Trash2, Users } from "lucide-react";
import "./Roster.css";

type Team = { id: string; name: string };
export default function Roster({
  teams,
  save,
  counts,
}: {
  teams: Team[];
  save: (teams: Team[]) => Promise<string>;
  counts: Map<string, number>;
}) {
  const [draft, update] = useState(teams),
    [names, setNames] = useState(""),
    [msg, show] = useState(""),
    [busy, lock] = useState(false);
  useEffect(() => {
    update(teams);
    setNames("");
  }, [teams]);
  const added = names
    .split(/\r?\n/)
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => ({ name, id: "" }));
  async function submit() {
    lock(true);
    try {
      const error = await save([...draft, ...added]);
      show(error || "팀을 저장했어요.");
    } catch {
      show("저장하지 못했어요. 연결을 확인해 주세요.");
    } finally {
      lock(false);
    }
  }
  return (
    <article className="roster team-editor">
      <h2>
        <Users /> 팀 관리
      </h2>
      <p>팀 이름만 등록하세요. 학생은 입장할 때 닉네임을 직접 정해요.</p>
      {draft.map((team, i) => {
        const count = counts.get(team.id) ?? 0;
        return (
          <div className="team-entry" key={team.id}>
            <input
              maxLength={48}
              aria-label={i + 1 + "번째 팀 이름"}
              value={team.name}
              disabled={busy}
              onChange={(e) => {
                update(
                  draft.map((t, j) =>
                    j === i ? { ...t, name: e.target.value } : t,
                  ),
                );
                show("");
              }}
            />
            <small>{count}명</small>
            <button
              disabled={busy || !!count}
              aria-label={team.name + " 삭제"}
              title={
                count ? "참여 기록이 있는 팀은 삭제할 수 없어요." : "팀 삭제"
              }
              onClick={() => {
                update(draft.filter((_, j) => i !== j));
                show("");
              }}
            >
              <Trash2 />
            </button>
          </div>
        );
      })}
      <label>
        <Plus /> 새 팀 이름 · 한 줄에 한 팀씩 입력하세요
        <textarea
          aria-label="새 팀 이름"
          disabled={busy}
          value={names}
          onChange={(e) => {
            setNames(e.target.value);
            show("");
          }}
          placeholder={"예시) 1팀\n2팀\n3팀"}
        />
      </label>
      <div className="row">
        <span role="status">{msg}</span>
        <span className="spacer" />
        <button
          disabled={busy}
          onClick={() => {
            update(teams);
            setNames("");
            show("");
          }}
        >
          되돌리기
        </button>
        <button className="primary" disabled={busy} onClick={submit}>
          {busy ? "저장 중…" : "팀 저장"}
        </button>
      </div>
    </article>
  );
}
