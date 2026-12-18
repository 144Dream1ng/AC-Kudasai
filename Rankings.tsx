import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import "./Roster.css";

type Submission = {
  id: string;
  name: string;
  team: string;
  score: number;
  bytes: number;
  ms: number;
  stamp: number;
};

type RankingsProps = { list: Submission[]; me: string; initial: Tab };
type Tab = "status" | "stats";
type Metric = "ms" | "bytes";
type BestBase = Submission & { studentKey: string };
type BestRow = BestBase & { rank: number };

function studentKeyOf(item: Submission): string {
  const id = item.id.trim();
  return id !== "" ? `id:${id}` : `name:${item.name.trim()}`;
}

function stampValue(stamp: number): number {
  return Number.isFinite(stamp) ? stamp : Number.POSITIVE_INFINITY;
}

function metricValueOf(item: Submission, metric: Metric): number {
  const value = item[metric];
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}

function compareNumbers(first: number, second: number): number {
  if (first === second) {
    return 0;
  }

  return first < second ? -1 : 1;
}

function compareByMetric(
  first: Submission,
  second: Submission,
  metric: Metric,
): number {
  return compareNumbers(
    metricValueOf(first, metric),
    metricValueOf(second, metric),
  );
}

function compareByStamp(first: Submission, second: Submission): number {
  return compareNumbers(stampValue(first.stamp), stampValue(second.stamp));
}

function formatNumber(value: number): string {
  return Number.isFinite(value) ? value.toLocaleString("ko-KR") : "—";
}

function formatStamp(stamp: number): string {
  if (!Number.isFinite(stamp)) {
    return "—";
  }

  const date = new Date(stamp);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export default function Rankings({ list, me, initial }: RankingsProps) {
  const [tab, setTab] = useState<Tab>(initial);
  const [metric, setMetric] = useState<Metric>("ms");
  const idPrefix = useId();
  const statusTabRef = useRef<HTMLButtonElement>(null);
  const statsTabRef = useRef<HTMLButtonElement>(null);
  const statusTabId = `${idPrefix}-status-tab`;
  const statsTabId = `${idPrefix}-stats-tab`;
  const statusPanelId = `${idPrefix}-status-panel`;
  const statsPanelId = `${idPrefix}-stats-panel`;

  const isMe = (item: { id: string; name: string }): boolean =>
    me !== "" && item.id === me;

  const chronological = useMemo(() => {
    return list
      .map((item, index) => ({ item, index }))
      .sort((first, second) => {
        const byStamp = compareByStamp(first.item, second.item);
        return byStamp !== 0 ? byStamp : first.index - second.index;
      })
      .map(({ item }) => item);
  }, [list]);

  const studentCount = useMemo(
    () => new Set(list.map(studentKeyOf)).size,
    [list],
  );

  const stats = useMemo<BestRow[]>(() => {
    const groups = new Map<string, Submission[]>();

    for (const item of list) {
      if (item.score !== 100) continue;
      const key = studentKeyOf(item);
      const bucket = groups.get(key);

      if (bucket) {
        bucket.push(item);
      } else {
        groups.set(key, [item]);
      }
    }

    const rows: BestBase[] = [];

    groups.forEach((items, studentKey) => {
      let best = items[0];

      if (!best) {
        return;
      }

      for (const candidate of items) {
        const metricOrder = compareByMetric(candidate, best, metric);

        if (
          metricOrder < 0 ||
          (metricOrder === 0 && compareByStamp(candidate, best) < 0)
        ) {
          best = candidate;
        }
      }

      rows.push({ ...best, studentKey });
    });

    rows.sort((first, second) => {
      const byMetric = compareByMetric(first, second, metric);

      if (byMetric !== 0) {
        return byMetric;
      }

      return (
        first.name.localeCompare(second.name, "ko") ||
        first.team.localeCompare(second.team, "ko") ||
        first.id.localeCompare(second.id, "ko")
      );
    });

    const top = rows;
    let previousValue: number | null = null;
    let currentRank = 0;

    return top.map((row, index) => {
      const value = metricValueOf(row, metric);

      if (previousValue === null || value !== previousValue) {
        currentRank = index + 1;
        previousValue = value;
      }

      return { ...row, rank: currentRank };
    });
  }, [list, metric]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }

    event.preventDefault();
    const next: Tab = tab === "status" ? "stats" : "status";
    setTab(next);

    if (next === "status") {
      statusTabRef.current?.focus();
    } else {
      statsTabRef.current?.focus();
    }
  };

  const metricLabel = metric === "ms" ? "실행 시간(ms)" : "코드 길이(B)";

  return (
    <section className="rankings" aria-label="제출 현황과 통계">
      <div className="rankings-header">
        <div>
          <p className="rankings-eyebrow">제출 기록</p>
          <h2 className="rankings-title">제출 현황과 통계</h2>
          <p className="rankings-subtitle">
            시간순 제출 기록과 학생별 최고 기록 통계를 확인합니다.
          </p>
        </div>
        <div className="rankings-summary" aria-live="polite">
          <span className="rankings-chip">제출 {list.length}건</span>
          <span className="rankings-chip">학생 {studentCount}명</span>
        </div>
      </div>

      <div
        className="rankings-tabs"
        role="tablist"
        aria-label="제출 기록 보기"
        onKeyDown={handleTabKeyDown}
      >
        <button
          type="button"
          role="tab"
          id={statusTabId}
          aria-selected={tab === "status"}
          aria-controls={statusPanelId}
          tabIndex={tab === "status" ? 0 : -1}
          className="rankings-tab"
          onClick={() => setTab("status")}
          ref={statusTabRef}
        >
          제출 현황
        </button>
        <button
          type="button"
          role="tab"
          id={statsTabId}
          aria-selected={tab === "stats"}
          aria-controls={statsPanelId}
          tabIndex={tab === "stats" ? 0 : -1}
          className="rankings-tab"
          onClick={() => setTab("stats")}
          ref={statsTabRef}
        >
          통계
        </button>
      </div>

      {tab === "status" ? (
        <div
          className="rankings-panel"
          role="tabpanel"
          id={statusPanelId}
          aria-labelledby={statusTabId}
          tabIndex={0}
        >
          {chronological.length === 0 ? (
            <div className="rankings-empty">
              <p className="rankings-empty-title">제출 기록이 없습니다.</p>
              <p className="rankings-empty-text">
                학생들이 제출하면 이곳에 시간순으로 표시됩니다.
              </p>
            </div>
          ) : (
            <>
              <p className="rankings-caption">
                제출 시간이 빠른 순서부터 표시합니다.
              </p>
              <div className="rankings-table-wrap">
                <table className="rankings-table">
                  <caption className="rankings-sr-only">
                    제출 현황 시간순 목록
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">시간</th>
                      <th scope="col">학생</th>
                      <th scope="col">팀</th>
                      <th scope="col" className="rankings-num">
                        점수
                      </th>
                      <th scope="col" className="rankings-num">
                        용량
                      </th>
                      <th scope="col" className="rankings-num">
                        실행 시간
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {chronological.map((item, index) => {
                      const mine = isMe(item);

                      return (
                        <tr
                          key={`${item.id}:${item.stamp}:${index}`}
                          className={mine ? "rankings-row-me" : undefined}
                        >
                          <td className="rankings-time">
                            {formatStamp(item.stamp)}
                          </td>
                          <td>
                            <span className="rankings-person">
                              <span>{item.name || "닉네임 없음"}</span>
                              {mine && (
                                <span className="rankings-me-badge">나</span>
                              )}
                            </span>
                          </td>
                          <td>
                            <span className="rankings-team">
                              {item.team || "—"}
                            </span>
                          </td>
                          <td className="rankings-num">
                            {formatNumber(item.score)}
                          </td>
                          <td className="rankings-num">
                            {formatNumber(item.bytes)} B
                          </td>
                          <td className="rankings-num">
                            {formatNumber(item.ms)} ms
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : (
        <div
          className="rankings-panel"
          role="tabpanel"
          id={statsPanelId}
          aria-labelledby={statsTabId}
          tabIndex={0}
        >
          <div className="rankings-stats-bar">
            <p className="rankings-caption">
              정답자 {stats.length}명 · 학생별 최고 기록 1개 · 동점은 공동 순위
            </p>
            <div
              className="rankings-sort"
              role="group"
              aria-label="통계 정렬 기준"
            >
              <span className="rankings-sort-label">정렬</span>
              <button
                type="button"
                className="rankings-sort-btn"
                aria-pressed={metric === "ms"}
                aria-label="실행 시간(ms) 낮은 순으로 정렬"
                onClick={() => setMetric("ms")}
              >
                실행 시간순
              </button>
              <button
                type="button"
                className="rankings-sort-btn"
                aria-pressed={metric === "bytes"}
                aria-label="코드 길이(B) 적은 순으로 정렬"
                onClick={() => setMetric("bytes")}
              >
                코드 길이순
              </button>
            </div>
          </div>

          {stats.length === 0 ? (
            <div className="rankings-empty">
              <p className="rankings-empty-title">표시할 통계가 없습니다.</p>
              <p className="rankings-empty-text">
                100점 제출부터 순위에 표시돼요.
              </p>
            </div>
          ) : (
            <div className="rankings-table-wrap">
              <table className="rankings-table">
                <caption className="rankings-sr-only">
                  학생별 최고 기록 통계, {metricLabel} 기준
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className="rankings-rank-col">
                      순위
                    </th>
                    <th scope="col">학생</th>
                    <th scope="col">팀</th>
                    <th
                      scope="col"
                      className={`rankings-num${metric === "ms" ? " rankings-col-active" : ""}`}
                      aria-sort={metric === "ms" ? "ascending" : "none"}
                    >
                      실행 시간(ms)
                    </th>
                    <th
                      scope="col"
                      className={`rankings-num${metric === "bytes" ? " rankings-col-active" : ""}`}
                      aria-sort={metric === "bytes" ? "ascending" : "none"}
                    >
                      코드 길이(B)
                    </th>
                    <th scope="col" className="rankings-num">
                      점수
                    </th>
                    <th>달성 시각</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.map((row) => {
                    const mine = isMe(row);

                    return (
                      <tr
                        key={row.studentKey}
                        className={mine ? "rankings-row-me" : undefined}
                      >
                        <td className="rankings-rank">
                          <span
                            className="rankings-rank-badge"
                            data-rank={row.rank <= 3 ? row.rank : undefined}
                          >
                            {row.rank}
                          </span>
                        </td>
                        <td>
                          <span className="rankings-person">
                            <span>{row.name || "닉네임 없음"}</span>
                            {mine && (
                              <span className="rankings-me-badge">나</span>
                            )}
                          </span>
                        </td>
                        <td>
                          <span className="rankings-team">
                            {row.team || "—"}
                          </span>
                        </td>
                        <td className="rankings-num">
                          {formatNumber(row.ms)} ms
                        </td>
                        <td className="rankings-num">
                          {formatNumber(row.bytes)} B
                        </td>
                        <td className="rankings-num">
                          {formatNumber(row.score)}
                        </td>
                        <td>{formatStamp(row.stamp)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
