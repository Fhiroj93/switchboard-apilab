"use client";

import { useEffect, useState } from "react";
import { LatestWorker, Outdated, TookTooLong } from "./latest-worker";

interface Round<Question, Answer> {
  question: Question;
  answer?: Answer;
  failed?: "slow" | "broken";
}

/**
 * Asks a worker whenever the question changes and keeps the last answer until the next one is there.
 * Pass null to ask nothing. The question has to keep its identity while it stays the same (useMemo).
 */
export function useAnswer<Question, Answer>(make: () => Worker, question: Question | null, limitMs?: number) {
  const [desk] = useState(() => new LatestWorker<Question, Answer>(make, limitMs));
  const [round, setRound] = useState<Round<Question, Answer> | null>(null);

  useEffect(() => () => desk.stop(), [desk]);
  useEffect(() => {
    if (question === null) return;
    desk.ask(question).then(
      (answer) => setRound({ question, answer }),
      (error: Error) => {
        if (!(error instanceof Outdated)) setRound((last) => ({ question, answer: last?.answer, failed: error instanceof TookTooLong ? "slow" : "broken" }));
      },
    );
  }, [desk, question]);

  const current = question !== null && round?.question === question;
  return { answer: question === null ? undefined : round?.answer, busy: question !== null && !current, failed: current ? round?.failed : undefined };
}
