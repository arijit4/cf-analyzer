import { problemKey } from './helpers.js';

export class SubmissionAnalyzer {
  constructor(problemSet = []) {
    this.problemSet = problemSet;
    this.lastSuggested = null;
  }

  setProblemSet(problemSet) {
    this.problemSet = Array.isArray(problemSet) ? problemSet : [];
  }

  processSubmissions(submissions) {
    const solved = new Map();
    const byDay = new Map();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (const submission of submissions) {
      const key = problemKey(submission.problem);
      if (submission.verdict === 'OK' && !solved.has(key)) solved.set(key, submission);

      const date = new Date(submission.creationTimeSeconds * 1000);
      date.setHours(0, 0, 0, 0);
      const dayKey = date.toISOString().slice(0, 10);
      byDay.set(dayKey, (byDay.get(dayKey) || 0) + 1);
    }

    let streak = 0;
    for (let i = 0; i < 90; i += 1) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      if ((byDay.get(date.toISOString().slice(0, 10)) || 0) > 0) streak += 1;
      else break;
    }

    let maxStreak = 0;
    let run = 0;
    for (let i = 0; i < 90; i += 1) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      const active = (byDay.get(date.toISOString().slice(0, 10)) || 0) > 0;
      if (active) {
        run += 1;
        maxStreak = Math.max(maxStreak, run);
      } else {
        run = 0;
      }
    }

    const activeDays = [...byDay.values()].filter(Boolean).length;
    return { solved, byDay, streak, maxStreak, activeDays };
  }

  buildSubmissionInsights(submissions, solved) {
    const problemStats = new Map();
    const tagStats = new Map();
    const lastSubs = submissions.slice(0, 180);

    for (const submission of submissions) {
      const problem = submission.problem;
      if (!problem || !problem.contestId || !problem.index) continue;

      const key = problemKey(problem);
      const tags = problem.tags || [];

      const stats = problemStats.get(key) || {
        attempts: 0,
        nonOkAttempts: 0,
        hadOk: false,
        lastTriedAt: 0,
        rating: problem.rating || null,
        tags
      };

      stats.attempts += 1;
      if (submission.verdict === 'OK') stats.hadOk = true;
      else stats.nonOkAttempts += 1;
      stats.lastTriedAt = Math.max(stats.lastTriedAt, submission.creationTimeSeconds || 0);
      problemStats.set(key, stats);

      for (const tag of tags) {
        const tagStat = tagStats.get(tag) || {
          attempts: 0,
          solvedProblems: new Set(),
          triedProblems: new Set(),
          nonOkAttempts: 0,
          recentAttempts: 0
        };

        tagStat.attempts += 1;
        tagStat.triedProblems.add(key);
        if (submission.verdict !== 'OK') tagStat.nonOkAttempts += 1;
        tagStats.set(tag, tagStat);
      }
    }

    solved.forEach((solution) => {
      const problem = solution.problem;
      if (!problem) return;
      const key = problemKey(problem);

      for (const tag of problem.tags || []) {
        const tagStat = tagStats.get(tag) || {
          attempts: 0,
          solvedProblems: new Set(),
          triedProblems: new Set(),
          nonOkAttempts: 0,
          recentAttempts: 0
        };
        tagStat.solvedProblems.add(key);
        tagStats.set(tag, tagStat);
      }
    });

    for (const submission of lastSubs) {
      const tags = submission.problem?.tags || [];
      for (const tag of tags) {
        const tagStat = tagStats.get(tag);
        if (!tagStat) continue;
        tagStat.recentAttempts += 1;
      }
    }

    return { problemStats, tagStats };
  }

  getWeakTags(insights, rating) {
    const low = Math.max(800, (rating || 1200) - 300);
    const high = (rating || 1200) + 500;
    const weak = [];

    insights.tagStats.forEach((value, tag) => {
      const solvedInBand = [...value.solvedProblems].filter((key) => {
        const pstat = insights.problemStats.get(key);
        const prating = pstat?.rating;
        return prating && prating >= low && prating <= high;
      }).length;

      const attemptsInBand = [...value.triedProblems].filter((key) => {
        const pstat = insights.problemStats.get(key);
        const prating = pstat?.rating;
        return prating && prating >= low && prating <= high;
      }).length;

      if (attemptsInBand < 2) return;
      const solveRate = solvedInBand / Math.max(1, attemptsInBand);
      if (solveRate > 0.58 && value.nonOkAttempts < 4) return;

      const weakness =
        (1 - solveRate) * 100 +
        Math.min(20, value.nonOkAttempts * 1.5) +
        Math.min(12, value.recentAttempts * 0.5);

      const solvedPct = Math.round(solveRate * 100);
      const failedCount = Math.max(0, attemptsInBand - solvedInBand);

      weak.push({
        tag,
        pct: solvedPct,
        failedPct: Math.max(0, 100 - solvedPct),
        solvedCount: solvedInBand,
        failedCount,
        attempts: attemptsInBand,
        weakness: Math.round(weakness)
      });
    });

    weak.sort((a, b) => b.weakness - a.weakness);
    return weak.slice(0, 6);
  }

  getUnexploredTags(insights, rating, weakTags) {
    const base = Math.max(800, rating || 1200);
    const low = Math.max(800, base - 100);
    const high = base + 500;
    const weakSet = new Set(weakTags.map((tag) => tag.tag));

    const bandTagTotals = new Map();
    for (const problem of this.problemSet) {
      if (!problem.rating || problem.rating < low || problem.rating > high) continue;
      for (const tag of problem.tags || []) {
        bandTagTotals.set(tag, (bandTagTotals.get(tag) || 0) + 1);
      }
    }

    const userExposure = new Map();
    insights.problemStats.forEach((pstat) => {
      if (!pstat.rating || pstat.rating < low || pstat.rating > high) return;
      for (const tag of pstat.tags || []) {
        userExposure.set(tag, (userExposure.get(tag) || 0) + 1);
      }
    });

    const unexplored = [];
    bandTagTotals.forEach((total, tag) => {
      if (total < 45 || weakSet.has(tag)) return;
      const seen = userExposure.get(tag) || 0;
      if (seen > 1) return;
      const score = Math.round(total * 1.2 - seen * 20);
      unexplored.push({ tag, seen, total, score });
    });

    unexplored.sort((a, b) => b.score - a.score);
    return unexplored.slice(0, 5);
  }

  pickProblem(rating, weakTags, unexploredTags, solved, insights, beginnerMode = false) {
    const base = beginnerMode ? 800 : Math.max(800, rating || 1200);
    const target = beginnerMode ? 900 : base + 200;
    const weakByTag = new Map(weakTags.map((tag) => [tag.tag, tag]));
    const unexploredByTag = new Map(unexploredTags.map((tag) => [tag.tag, tag]));

    const ranges = beginnerMode
      ? [
          [800, 800],
          [800, 900],
          [800, 1100],
          [800, 1200]
        ]
      : [
          [base + 50, base + 450],
          [base - 100, base + 600],
          [800, base + 800]
        ];

    let pool = [];
    for (const [low, high] of ranges) {
      pool = this.problemSet.filter((problem) => {
        if (!problem.rating) return false;
        if (solved.has(problemKey(problem))) return false;
        return problem.rating >= low && problem.rating <= high;
      });
      if (pool.length) break;
    }

    if (!pool.length) return { problem: null, reasons: [] };

    const unseenPool = pool.filter((problem) => {
      const pstat = insights.problemStats.get(problemKey(problem));
      return !pstat || pstat.attempts === 0;
    });
    if (unseenPool.length) pool = unseenPool;

    const candidates = pool.map((problem) => {
      const key = problemKey(problem);
      const tags = problem.tags || [];
      const pstat = insights.problemStats.get(key);

      const diff = (problem.rating || target) - base;
      const ratingDelta = Math.abs((problem.rating || target) - target);
      let score = Math.max(0, 42 - ratingDelta / 9);
      let levelReason = '';

      if (beginnerMode && problem.rating === 800) score += 24;
      else if (beginnerMode && problem.rating <= 900) score += 12;

      if (problem.rating >= base + 100 && problem.rating <= base + 350) {
        score += 10;
        levelReason = `Level fit: +${diff} vs your rating.`;
      } else {
        levelReason = `Level fit: ${diff >= 0 ? '+' : ''}${diff} vs your rating.`;
      }

      const weakHits = tags
        .map((tag) => weakByTag.get(tag))
        .filter(Boolean)
        .sort((a, b) => b.weakness - a.weakness);

      const unexploredHits = tags
        .map((tag) => unexploredByTag.get(tag))
        .filter(Boolean)
        .sort((a, b) => b.score - a.score);

      const reasons = [];
      if (weakHits.length) {
        score += 16 + Math.min(24, weakHits[0].weakness * 0.22 + weakHits.length * 3);
        const weak = weakHits[0];
        reasons.push(`Weak tag ${weak.tag}: ${weak.failedCount}/${weak.attempts} failed (${weak.failedPct}%).`);

        if (weakHits[1]) {
          const weak2 = weakHits[1];
          reasons.push(`Also weak in ${weak2.tag}: ${weak2.failedCount}/${weak2.attempts} failed (${weak2.failedPct}%).`);
        }
      }

      if (unexploredHits.length) {
        score += 12 + Math.min(10, unexploredHits.length * 4);
        const unexplored = unexploredHits[0];
        reasons.push(`Low exposure to ${unexplored.tag}: ${unexplored.seen} attempts, ${unexplored.total} problems in your band.`);
      }

      if (!pstat || pstat.attempts === 0) {
        score += 15;
        reasons.push('New problem: you have 0 attempts on this problem.');
      } else {
        score -= Math.min(18, pstat.attempts * 6);
      }

      const unseenTags = tags.filter((tag) => !insights.tagStats.has(tag)).length;
      if (unseenTags > 0 && weakHits.length === 0) score += Math.min(4, unseenTags);

      if (beginnerMode) {
        reasons.unshift('Beginner mode: prioritizing 800-rated fundamentals.');
      }

      if (reasons.length < 2) reasons.push(levelReason);
      score += Math.random() * 2;

      return { problem, score, reasons, triedBefore: !!pstat && pstat.attempts > 0 };
    });

    candidates.sort((a, b) => b.score - a.score);
    const top = candidates.slice(0, Math.min(8, candidates.length));

    let pick = top[0];
    if (this.lastSuggested && top.length > 1) {
      const filtered = top.filter((candidate) => problemKey(candidate.problem) !== problemKey(this.lastSuggested));
      if (filtered.length) pick = filtered[0];
    }

    if (pick.reasons.length < 2) {
      pick.reasons.push('Weak-point practice: unsolved in your target range.');
    }

    this.lastSuggested = pick.problem;
    return { problem: pick.problem, reasons: pick.reasons.slice(0, 3), triedBefore: pick.triedBefore };
  }

  buildDistBuckets(solved) {
    const buckets = [];
    for (let rating = 800; rating <= 3200; rating += 200) buckets.push({ r: rating, count: 0 });

    solved.forEach((submission) => {
      const prating = submission.problem.rating;
      if (!prating) return;
      const bucket = buckets.find((item) => prating >= item.r && prating < item.r + 200);
      if (bucket) bucket.count += 1;
    });

    return buckets;
  }
}
