import { useEffect, useRef, useState, type ChangeEvent } from "react";
import "./Roster.css";

type Member = { id: string; name: string };
type Team = { id: string; name: string; members: Member[] };
type RosterProps = {
  teams: Team[];
  save: (teams: Team[]) => Promise<string>;
};

type DraftMember = Member & { key: number };
type DraftTeam = {
  key: number;
  id: string;
  name: string;
  members: DraftMember[];
};
type Notice = { kind: "success" | "error"; text: string };

let localKeySeed = 0;

function makeKey(): number {
  localKeySeed += 1;
  return localKeySeed;
}

function toDraft(teams: Team[]): DraftTeam[] {
  return teams.map((team) => ({
    key: makeKey(),
    id: team.id,
    name: team.name,
    members: team.members.map((member) => ({
      key: makeKey(),
      id: member.id,
      name: member.name,
    })),
  }));
}

function snapshotOf(teams: Team[]): string {
  return JSON.stringify(
    teams.map((team) => [
      team.id,
      team.name,
      team.members.map((member) => [member.id, member.name]),
    ]),
  );
}

function toPayload(draft: DraftTeam[]): Team[] {
  return draft.map((team) => ({
    id: team.id,
    name: team.name.trim(),
    members: team.members.map((member) => ({
      id: member.id,
      name: member.name.trim(),
    })),
  }));
}

function countMembers(teams: DraftTeam[]): number {
  return teams.reduce((sum, team) => sum + team.members.length, 0);
}

function validateDraft(draft: DraftTeam[]): string | null {
  for (const [teamIndex, team] of draft.entries()) {
    if (!team.name.trim()) {
      return `${teamIndex + 1}번째 팀의 이름을 입력해 주세요.`;
    }

    for (const [memberIndex, member] of team.members.entries()) {
      if (!member.name.trim()) {
        return `'${team.name.trim()}' 팀의 ${memberIndex + 1}번째 학생 이름을 입력해 주세요.`;
      }
    }
  }

  return null;
}

function parseTeamsJson(text: string): DraftTeam[] {
  let parsed: unknown;

  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new Error(
      "JSON 파일을 읽을 수 없습니다. 올바른 JSON인지 확인해 주세요.",
    );
  }

  if (!Array.isArray(parsed)) {
    throw new Error(
      "JSON 형식이 올바르지 않습니다. 팀 목록 배열이 필요합니다.",
    );
  }

  if (
    parsed.some((row) => row && ("팀" in Object(row) || "team" in Object(row)))
  ) {
    const grouped = new Map<string, Team>();
    for (const row of parsed) {
      const team = row?.팀 ?? row?.team,
        name = row?.이름 ?? row?.name;
      if (
        typeof team !== "string" ||
        !team.trim() ||
        typeof name !== "string" ||
        !name.trim()
      )
        throw Error("각 행의 팀과 이름을 확인해 주세요.");
      const key = team.trim();
      if (!grouped.has(key))
        grouped.set(key, { id: "", name: key, members: [] });
      grouped.get(key)!.members.push({ id: "", name: name.trim() });
    }
    return toDraft([...grouped.values()]);
  }
  const draft: DraftTeam[] = [];

  parsed.forEach((rawTeam, teamIndex) => {
    if (
      typeof rawTeam !== "object" ||
      rawTeam === null ||
      Array.isArray(rawTeam)
    ) {
      throw new Error(`${teamIndex + 1}번째 팀이 객체 형식이 아닙니다.`);
    }

    const team = rawTeam as Record<string, unknown>;

    const rawName = team.name;

    if (typeof rawName !== "string" || rawName.trim() === "") {
      throw new Error(`${teamIndex + 1}번째 팀에 이름이 없습니다.`);
    }

    const teamName = rawName.trim();
    const membersRaw = team.members;

    if (membersRaw !== undefined && !Array.isArray(membersRaw)) {
      throw new Error(`'${teamName}' 팀의 members는 배열이어야 합니다.`);
    }

    const members: DraftMember[] = [];
    const membersArray: unknown[] = Array.isArray(membersRaw) ? membersRaw : [];

    membersArray.forEach((rawMember, memberIndex) => {
      if (
        typeof rawMember !== "object" ||
        rawMember === null ||
        Array.isArray(rawMember)
      ) {
        throw new Error(
          `'${teamName}' 팀의 ${memberIndex + 1}번째 학생이 객체 형식이 아닙니다.`,
        );
      }

      const member = rawMember as Record<string, unknown>;
      const rawMemberName = member.name;

      if (typeof rawMemberName !== "string" || rawMemberName.trim() === "") {
        throw new Error(
          `'${teamName}' 팀의 ${memberIndex + 1}번째 학생에 이름이 없습니다.`,
        );
      }

      members.push({
        key: makeKey(),
        id: typeof member.id === "string" ? member.id : "",
        name: rawMemberName.trim(),
      });
    });

    draft.push({
      key: makeKey(),
      id: typeof team.id === "string" ? team.id : "",
      name: teamName,
      members,
    });
  });

  return draft;
}

export default function Roster({ teams, save }: RosterProps) {
  const snapshot = snapshotOf(teams);
  const lastSnapshotRef = useRef(snapshot);
  const [draft, setDraft] = useState<DraftTeam[]>(() => toDraft(teams));
  const [tsv, setTsv] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (snapshot === lastSnapshotRef.current) {
      return;
    }

    lastSnapshotRef.current = snapshot;
    setDraft(toDraft(teams));
  }, [snapshot, teams]);

  const mutateDraft = (updater: (previous: DraftTeam[]) => DraftTeam[]) => {
    setDraft(updater);
    setNotice(null);
  };

  const addTeam = () => {
    const newTeam: DraftTeam = {
      key: makeKey(),
      id: "",
      name: "",
      members: [],
    };
    mutateDraft((previous) => [...previous, newTeam]);
  };

  const renameTeam = (teamKey: number, name: string) => {
    mutateDraft((previous) =>
      previous.map((team) => (team.key === teamKey ? { ...team, name } : team)),
    );
  };

  const deleteTeam = (teamKey: number) => {
    mutateDraft((previous) => previous.filter((team) => team.key !== teamKey));
  };

  const addMember = (teamKey: number) => {
    const newMember: DraftMember = { key: makeKey(), id: "", name: "" };
    mutateDraft((previous) =>
      previous.map((team) =>
        team.key === teamKey
          ? { ...team, members: [...team.members, newMember] }
          : team,
      ),
    );
  };

  const renameMember = (teamKey: number, memberKey: number, name: string) => {
    mutateDraft((previous) =>
      previous.map((team) =>
        team.key === teamKey
          ? {
              ...team,
              members: team.members.map((member) =>
                member.key === memberKey ? { ...member, name } : member,
              ),
            }
          : team,
      ),
    );
  };

  const deleteMember = (teamKey: number, memberKey: number) => {
    mutateDraft((previous) =>
      previous.map((team) =>
        team.key === teamKey
          ? {
              ...team,
              members: team.members.filter(
                (member) => member.key !== memberKey,
              ),
            }
          : team,
      ),
    );
  };

  const moveMember = (
    fromTeamKey: number,
    memberKey: number,
    toTeamKey: number,
  ) => {
    if (fromTeamKey === toTeamKey) {
      return;
    }

    mutateDraft((previous) => {
      const source = previous.find((team) => team.key === fromTeamKey);
      const targetExists = previous.some((team) => team.key === toTeamKey);
      const member = source?.members.find((item) => item.key === memberKey);

      if (!source || !member || !targetExists) {
        return previous;
      }

      return previous.map((team) => {
        if (team.key === fromTeamKey) {
          return {
            ...team,
            members: team.members.filter((item) => item.key !== memberKey),
          };
        }

        if (team.key === toTeamKey) {
          return { ...team, members: [...team.members, member] };
        }

        return team;
      });
    });
  };

  const resetDraft = () => {
    setDraft(toDraft(teams));
    setNotice(null);
  };

  const handlePasteAdd = () => {
    if (!tsv.trim()) {
      setNotice({ kind: "error", text: "붙여넣을 내용을 입력해 주세요." });
      return;
    }

    const next = draft.map((team) => ({
      ...team,
      members: team.members.map((member) => ({ ...member })),
    }));

    let added = 0;
    let skipped = 0;

    for (const line of tsv.split(/\r?\n/)) {
      if (!line.trim()) {
        continue;
      }

      const cells = line.split("\t");
      const teamName = (cells[0] ?? "").trim();
      const studentName = (cells[1] ?? "").trim();

      if (!teamName || !studentName) {
        skipped += 1;
        continue;
      }

      let target = next.find((team) => team.name.trim() === teamName);

      if (!target) {
        target = { key: makeKey(), id: "", name: teamName, members: [] };
        next.push(target);
      }

      target.members.push({ key: makeKey(), id: "", name: studentName });
      added += 1;
    }

    if (added === 0) {
      setNotice({
        kind: "error",
        text: "추가할 줄이 없습니다. 팀명과 학생명을 탭(Tab)으로 구분해 주세요.",
      });
      return;
    }

    setDraft(next);
    setTsv("");
    setNotice({
      kind: "success",
      text: `${added}명을 추가했습니다.${
        skipped > 0 ? ` 형식이 맞지 않는 ${skipped}줄은 건너뛰었습니다.` : ""
      }`,
    });
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    try {
      if (file.size > 900 * 1024) {
        setNotice({
          kind: "error",
          text: "JSON 파일이 너무 큽니다. 900KB 이하 파일을 선택해 주세요.",
        });
        return;
      }

      const text = await file.text();
      const imported = parseTeamsJson(text);

      setDraft(imported);
      setTsv("");
      setNotice({
        kind: "success",
        text: `JSON에서 ${imported.length}개 팀, ${countMembers(imported)}명을 불러왔습니다.`,
      });
    } catch (error) {
      setNotice({
        kind: "error",
        text:
          error instanceof Error && error.message
            ? error.message
            : "JSON 파일을 읽지 못했습니다.",
      });
    } finally {
      input.value = "";
    }
  };

  const handleExport = () => {
    const payload = toPayload(draft);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = "roster.json";
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const handleSave = async () => {
    if (saving) {
      return;
    }

    const validationError = validateDraft(draft);

    if (validationError) {
      setNotice({ kind: "error", text: validationError });
      return;
    }

    const payload = toPayload(draft);
    setSaving(true);
    setNotice(null);

    try {
      const result = await save(payload);

      if (result) {
        setNotice({ kind: "error", text: result });
      } else {
        setDraft((previous) =>
          previous.map((team) => ({
            ...team,
            name: team.name.trim(),
            members: team.members.map((member) => ({
              ...member,
              name: member.name.trim(),
            })),
          })),
        );
        setNotice({ kind: "success", text: "명단을 저장했습니다." });
      }
    } catch (error) {
      setNotice({
        kind: "error",
        text:
          error instanceof Error && error.message
            ? error.message
            : "저장 중 오류가 발생했습니다. 다시 시도해 주세요.",
      });
    } finally {
      setSaving(false);
    }
  };

  const totalMembers = countMembers(draft);
  const hasMultipleTeams = draft.length > 1;

  return (
    <section className="roster" aria-label="팀 명단 편집" aria-busy={saving}>
      <div className="roster-header">
        <div>
          <p className="roster-eyebrow">교사용 명단</p>
          <h2 className="roster-title">팀 명단 관리</h2>
          <p className="roster-subtitle">
            팀과 학생을 추가·수정·삭제하고, 학생을 다른 팀으로 옮길 수 있습니다.
          </p>
        </div>
        <div className="roster-summary" aria-live="polite">
          <span className="roster-chip">{draft.length}개 팀</span>
          <span className="roster-chip">{totalMembers}명</span>
        </div>
      </div>

      <div className="roster-actions">
        <button
          type="button"
          className="roster-btn roster-btn-secondary"
          onClick={addTeam}
          disabled={saving}
        >
          + 팀 추가
        </button>
        <span className="roster-actions-spacer" aria-hidden="true" />
        <button
          type="button"
          className="roster-btn roster-btn-ghost"
          onClick={resetDraft}
          disabled={saving}
        >
          되돌리기
        </button>
        <button
          type="button"
          className="roster-btn roster-btn-primary"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? "저장 중…" : "저장"}
        </button>
      </div>

      {notice && (
        <p
          className={`roster-notice roster-notice-${notice.kind}`}
          role={notice.kind === "error" ? "alert" : "status"}
        >
          {notice.text}
        </p>
      )}

      {draft.length === 0 ? (
        <div className="roster-empty">
          <p className="roster-empty-title">아직 팀이 없습니다.</p>
          <p className="roster-empty-text">
            ‘팀 추가’를 누르거나 아래 TSV·JSON으로 명단을 불러오세요.
          </p>
        </div>
      ) : (
        <div className="roster-teams">
          {draft.map((team, teamIndex) => {
            const teamLabel = team.name.trim() || `${teamIndex + 1}번째 팀`;

            return (
              <article className="roster-team" key={team.key}>
                <div className="roster-team-head">
                  <div className="roster-team-name">
                    <span className="roster-label">팀 이름</span>
                    <input
                      className="roster-input roster-input-team"
                      value={team.name}
                      onChange={(event) =>
                        renameTeam(team.key, event.target.value)
                      }
                      placeholder="예: 1팀"
                      aria-label={`${teamLabel} 이름`}
                      disabled={saving}
                    />
                  </div>
                  <button
                    type="button"
                    className="roster-btn roster-btn-danger roster-btn-sm"
                    onClick={() => deleteTeam(team.key)}
                    aria-label={`${teamLabel} 삭제`}
                    disabled={saving}
                  >
                    팀 삭제
                  </button>
                </div>

                <div className="roster-team-meta">
                  <span>학생 {team.members.length}명</span>
                  {team.id === "" && (
                    <span className="roster-badge">새 팀</span>
                  )}
                </div>

                <div className="roster-members">
                  {team.members.length === 0 ? (
                    <p className="roster-member-empty">아직 학생이 없습니다.</p>
                  ) : (
                    team.members.map((member, memberIndex) => {
                      const memberLabel =
                        member.name.trim() || `${memberIndex + 1}번째 학생`;

                      return (
                        <div className="roster-member-row" key={member.key}>
                          <input
                            className="roster-input"
                            value={member.name}
                            onChange={(event) =>
                              renameMember(
                                team.key,
                                member.key,
                                event.target.value,
                              )
                            }
                            placeholder="학생 이름"
                            aria-label={`${teamLabel} ${memberLabel} 이름`}
                            disabled={saving}
                          />
                          <select
                            className="roster-select"
                            value=""
                            onChange={(event) => {
                              const targetKey = event.target.value;

                              if (targetKey !== "") {
                                moveMember(
                                  team.key,
                                  member.key,
                                  Number(targetKey),
                                );
                              }
                            }}
                            aria-label={`${memberLabel} 다른 팀으로 이동`}
                            disabled={saving || !hasMultipleTeams}
                          >
                            <option value="">
                              {hasMultipleTeams ? "팀 이동" : "이동할 팀 없음"}
                            </option>
                            {draft
                              .filter((other) => other.key !== team.key)
                              .map((other, otherIndex) => (
                                <option key={other.key} value={other.key}>
                                  {other.name.trim() ||
                                    `${otherIndex + 1}번째 팀`}
                                </option>
                              ))}
                          </select>
                          <button
                            type="button"
                            className="roster-icon-btn"
                            onClick={() => deleteMember(team.key, member.key)}
                            aria-label={`${memberLabel} 삭제`}
                            disabled={saving}
                          >
                            삭제
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                <button
                  type="button"
                  className="roster-add-member"
                  onClick={() => addMember(team.key)}
                  disabled={saving}
                >
                  + 학생 추가
                </button>
              </article>
            );
          })}
        </div>
      )}

      <div className="roster-tools">
        <section className="roster-tool-card" aria-label="엑셀 붙여넣기">
          <h3 className="roster-tool-title">엑셀 붙여넣기</h3>
          <p className="roster-tool-desc">
            한 줄에 <strong>팀명</strong>과 <strong>학생명</strong>을
            탭(Tab)으로 구분해 붙여넣으세요. 같은 이름의 팀이 이미 있으면 학생을
            이어서 추가합니다.
          </p>
          <textarea
            className="roster-textarea"
            value={tsv}
            onChange={(event) => setTsv(event.target.value)}
            rows={4}
            placeholder={"예시:\n1팀\t김민수\n1팀\t이서연"}
            aria-label="팀명과 학생명 TSV 입력"
            disabled={saving}
          />
          <button
            type="button"
            className="roster-btn roster-btn-secondary"
            onClick={handlePasteAdd}
            disabled={saving || tsv.trim() === ""}
          >
            명단에 추가
          </button>
        </section>

        <section
          className="roster-tool-card"
          aria-label="JSON 가져오기와 내보내기"
        >
          <h3 className="roster-tool-title">JSON 가져오기 / 내보내기</h3>
          <p className="roster-tool-desc">
            팀 ID, 팀 이름, 학생 ID, 학생 이름만 주고받습니다. 비밀번호 같은
            민감한 정보는 포함하지 않습니다.
          </p>
          <div className="roster-json-actions">
            <label
              className={`roster-btn roster-btn-ghost roster-file-label${
                saving ? " roster-btn-disabled" : ""
              }`}
            >
              JSON 가져오기
              <input
                type="file"
                accept=".json,application/json"
                className="roster-file-input"
                onChange={handleImportFile}
                disabled={saving}
              />
            </label>
            <button
              type="button"
              className="roster-btn roster-btn-secondary"
              onClick={handleExport}
              disabled={saving}
            >
              JSON 내보내기
            </button>
          </div>
          <p className="roster-tool-note">
            가져오기는 현재 편집 중인 명단을 바꿉니다. 내보내기는 저장 전 내용도
            파일로 만듭니다.
          </p>
        </section>
      </div>
    </section>
  );
}
