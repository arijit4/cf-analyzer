import { mapToObject, objectToMap } from '../core/helpers.js';
import { SubmissionAnalyzer } from '../core/SubmissionAnalyzer.js';
import { CodeforcesApi } from '../services/CodeforcesApi.js';
import { StateStorage } from '../services/StateStorage.js';
import { Renderer } from '../ui/Renderer.js';

export class CFAnalyzerApp {
  constructor() {
    this.storage = new StateStorage('cf_analyzer_state_v1');
    this.api = new CodeforcesApi();
    this.user = null;
    this.submissions = [];
    this.ratingHistory = [];
    this.problemSet = [];
    this.latestWeakTags = [];
    this.latestSuggestion = null;
    this.latestDistBuckets = [];
    this.isBeginnerUser = false;
    this.resizeTimeout = null;

    this.elements = this.collectElements();
    this.analyzer = new SubmissionAnalyzer();
    this.renderer = new Renderer(this.elements, {
      getCalendarWindowDays: () => this.getCalendarWindowDays(),
      weakTagUrl: (tag) => this.weakTagUrl(tag)
    });
  }

  collectElements() {
    const $ = (selector) => document.querySelector(selector);
    return {
      form: $('#searchForm'),
      input: $('#handleInput'),
      analyzeBtn: $('#analyzeBtn'),
      newProblemBtn: $('#newProblemBtn'),
      loader: $('#loader'),
      errorBox: $('#errorBox'),
      results: $('#results'),

      avatarImg: $('#avatar'),
      rankBadge: $('#rankBadge'),
      handleDisplay: $('#handleDisplay'),
      countryEl: $('#country'),
      ratingEl: $('#rating'),
      maxRatingEl: $('#maxRating'),
      lastDeltaEl: $('#lastDelta'),
      solvedCountEl: $('#solvedCount'),
      totalSubsEl: $('#totalSubs'),
      contributionEl: $('#contribution'),

      curStreakEl: $('#currentStreak'),
      maxStreakEl: $('#maxStreak'),
      activeDaysEl: $('#activeDays'),
      calendarEl: $('#activityCalendar'),
      streakWindowMetaEl: $('#streakWindowMeta'),

      problemArea: $('#problemCard'),
      weakTagsEl: $('#weakTags'),

      ratingCanvas: $('#ratingChart'),
      contestCountEl: $('#contestCount'),
      bestRankEl: $('#bestRank'),
      worstRankEl: $('#worstRank'),
      avgDeltaEl: $('#avgDelta'),
      barsEl: $('#ratingBars'),

      cppHandleEl: $('#cppHandle'),
      cppRatingEl: $('#cppRating'),
      cppTagsEl: $('#cppTags'),
      cppUrlEl: $('#cppUrl')
    };
  }

  init() {
    const { form, input, newProblemBtn } = this.elements;

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const handle = input.value.trim();
      if (handle) this.run(handle);
    });

    newProblemBtn.addEventListener('click', () => {
      this.refreshSuggestion();
    });

    window.addEventListener('resize', () => {
      clearTimeout(this.resizeTimeout);
      this.resizeTimeout = setTimeout(() => {
        if (this.renderer.latestStreakData) this.renderer.renderStreak(this.renderer.latestStreakData);
        if (this.ratingHistory.length) this.renderer.drawChart(this.ratingHistory);
      }, 150);
    });

    const cached = this.storage.load();
    if (cached) this.restoreFromLocalState(cached);

    const queryHandle = new URLSearchParams(location.search).get('handle');
    if (queryHandle) {
      input.value = queryHandle;
      this.run(queryHandle);
    }
  }

  weakTagUrl(tag) {
    return `https://codeforces.com/problemset?order=BY_RATING_ASC&tags=${encodeURIComponent(tag)}`;
  }

  getCalendarWindowDays() {
    const { calendarEl } = this.elements;
    const width = calendarEl?.clientWidth || 0;
    if (!width) return 70;

    const style = getComputedStyle(calendarEl);
    const cell = parseFloat(style.getPropertyValue('--cal-cell')) || 9;
    const gap = parseFloat(style.getPropertyValue('--cal-gap')) || 3;
    const weekWidth = cell + gap;
    const weekCols = Math.max(4, Math.floor((width + gap) / weekWidth));
    return Math.max(28, Math.min(364, weekCols * 7));
  }

  async run(handle) {
    const { errorBox, results, loader, analyzeBtn } = this.elements;
    this.renderer.hide(errorBox);
    this.renderer.hide(results);
    errorBox.textContent = '';
    this.renderer.show(loader);
    analyzeBtn.disabled = true;
    analyzeBtn.textContent = 'analyzing...';

    try {
      const [user, problemSet] = await Promise.all([this.api.getUserInfo(handle), this.api.getProblemSet()]);
      this.user = user;
      this.problemSet = problemSet;
      this.analyzer.setProblemSet(problemSet);

      const [submissions, history] = await Promise.all([
        this.api.getUserStatus(handle),
        this.api.getUserRating(handle)
      ]);

      this.submissions = submissions;
      this.ratingHistory = history;

      const streakData = this.analyzer.processSubmissions(this.submissions);
      const insights = this.analyzer.buildSubmissionInsights(this.submissions, streakData.solved);
      this.isBeginnerUser = this.submissions.length === 0;

      const weakTags = this.isBeginnerUser ? [] : this.analyzer.getWeakTags(insights, this.user.rating);
      const unexploredTags = this.isBeginnerUser
        ? []
        : this.analyzer.getUnexploredTags(insights, this.user.rating, weakTags);
      const suggestion = this.analyzer.pickProblem(
        this.user.rating,
        weakTags,
        unexploredTags,
        streakData.solved,
        insights,
        this.isBeginnerUser
      );

      this.latestWeakTags = weakTags;
      this.latestSuggestion = suggestion;
      this.latestDistBuckets = this.analyzer.buildDistBuckets(streakData.solved);

      this.renderDashboard(streakData);
      this.persistState(handle, streakData);
    } catch (error) {
      console.error(error);
      errorBox.textContent = error.message || 'Something went wrong. Please try again.';
      this.renderer.show(errorBox);
    } finally {
      this.renderer.hide(loader);
      analyzeBtn.disabled = false;
      analyzeBtn.textContent = 'analyze';
    }
  }

  refreshSuggestion() {
    if (!this.user) return;

    const streakData = this.analyzer.processSubmissions(this.submissions);
    const insights = this.analyzer.buildSubmissionInsights(this.submissions, streakData.solved);
    this.isBeginnerUser = this.submissions.length === 0;

    const weakTags = this.isBeginnerUser ? [] : this.analyzer.getWeakTags(insights, this.user.rating);
    const unexploredTags = this.isBeginnerUser
      ? []
      : this.analyzer.getUnexploredTags(insights, this.user.rating, weakTags);

    const suggestion = this.analyzer.pickProblem(
      this.user.rating,
      weakTags,
      unexploredTags,
      streakData.solved,
      insights,
      this.isBeginnerUser
    );

    this.latestWeakTags = weakTags;
    this.latestSuggestion = suggestion;

    this.renderer.setBeginnerMode(this.isBeginnerUser);
    this.renderer.renderSuggestion(suggestion, weakTags);
    this.renderer.renderCppSnippet(this.user, suggestion.problem, weakTags);

    this.persistState(this.user.handle, streakData);
  }

  renderDashboard(streakData) {
    const {
      solvedCountEl,
      totalSubsEl,
      contributionEl,
      results,
      contestCountEl,
      bestRankEl,
      worstRankEl,
      avgDeltaEl
    } = this.elements;

    this.renderer.renderProfile(this.user);
    this.renderer.renderDelta(this.ratingHistory);

    solvedCountEl.textContent = streakData.solved.size.toLocaleString();
    totalSubsEl.textContent = this.submissions.length.toLocaleString();
    const contribution = this.user.contribution ?? 0;
    contributionEl.textContent = `${contribution > 0 ? '+' : ''}${contribution}`;

    this.renderer.show(results);
    this.renderer.renderStreak(streakData);

    this.renderer.setBeginnerMode(this.isBeginnerUser);
    this.renderer.renderSuggestion(this.latestSuggestion, this.latestWeakTags);
    this.renderer.renderCppSnippet(this.user, this.latestSuggestion.problem, this.latestWeakTags);

    contestCountEl.textContent = `${this.ratingHistory.length} contest${this.ratingHistory.length !== 1 ? 's' : ''}`;
    if (this.ratingHistory.length) {
      bestRankEl.textContent = `#${Math.min(...this.ratingHistory.map((item) => item.rank)).toLocaleString()}`;
      worstRankEl.textContent = `#${Math.max(...this.ratingHistory.map((item) => item.rank)).toLocaleString()}`;
      const avgDelta = Math.round(
        this.ratingHistory.reduce((sum, item) => sum + item.newRating - item.oldRating, 0) /
          this.ratingHistory.length
      );
      avgDeltaEl.textContent = `${avgDelta >= 0 ? '+' : ''}${avgDelta}`;
      avgDeltaEl.style.color = avgDelta >= 0 ? 'var(--green)' : 'var(--red)';
    } else {
      bestRankEl.textContent = '—';
      worstRankEl.textContent = '—';
      avgDeltaEl.textContent = '—';
    }

    this.renderer.drawChart(this.ratingHistory);
    this.renderer.renderDistBuckets(this.latestDistBuckets);
  }

  persistState(handle, streakData) {
    if (!this.user) return;

    this.storage.save({
      version: 1,
      savedAt: Date.now(),
      handle,
      user: this.user,
      ratingHistory: this.ratingHistory,
      weakTags: this.latestWeakTags,
      suggestion: this.latestSuggestion,
      isBeginnerUser: this.isBeginnerUser,
      solvedCount: streakData.solved.size,
      totalSubs: this.submissions.length,
      contribution: this.user.contribution ?? 0,
      streak: {
        streak: streakData.streak,
        maxStreak: streakData.maxStreak,
        activeDays: streakData.activeDays,
        byDay: mapToObject(streakData.byDay)
      },
      distBuckets: this.latestDistBuckets
    });
  }

  restoreFromLocalState(state) {
    if (!state?.user) return false;

    const {
      input,
      solvedCountEl,
      totalSubsEl,
      contributionEl,
      results,
      contestCountEl,
      bestRankEl,
      worstRankEl,
      avgDeltaEl
    } = this.elements;

    this.user = state.user;
    this.ratingHistory = Array.isArray(state.ratingHistory) ? state.ratingHistory : [];
    this.isBeginnerUser = !!state.isBeginnerUser;
    this.latestWeakTags = Array.isArray(state.weakTags) ? state.weakTags : [];
    this.latestSuggestion = state.suggestion || null;
    this.latestDistBuckets = Array.isArray(state.distBuckets) ? state.distBuckets : [];
    this.analyzer.lastSuggested = this.latestSuggestion?.problem || null;

    if (typeof state.handle === 'string' && state.handle.trim()) {
      input.value = state.handle;
    }

    this.renderer.renderProfile(this.user);
    this.renderer.renderDelta(this.ratingHistory);

    solvedCountEl.textContent = Number(state.solvedCount || 0).toLocaleString();
    totalSubsEl.textContent = Number(state.totalSubs || 0).toLocaleString();
    const contribution = this.user.contribution ?? state.contribution ?? 0;
    contributionEl.textContent = `${contribution > 0 ? '+' : ''}${contribution}`;

    this.renderer.show(results);

    const streakState = state.streak || {};
    const restoredStreak = {
      streak: Number(streakState.streak || 0),
      maxStreak: Number(streakState.maxStreak || 0),
      activeDays: Number(streakState.activeDays || 0),
      byDay: objectToMap(streakState.byDay)
    };

    this.renderer.renderStreak(restoredStreak);
    this.renderer.setBeginnerMode(this.isBeginnerUser);
    this.renderer.renderSuggestion(this.latestSuggestion, this.latestWeakTags);
    this.renderer.renderCppSnippet(this.user, this.latestSuggestion?.problem || null, this.latestWeakTags);

    contestCountEl.textContent = `${this.ratingHistory.length} contest${this.ratingHistory.length !== 1 ? 's' : ''}`;
    if (this.ratingHistory.length) {
      bestRankEl.textContent = `#${Math.min(...this.ratingHistory.map((item) => item.rank)).toLocaleString()}`;
      worstRankEl.textContent = `#${Math.max(...this.ratingHistory.map((item) => item.rank)).toLocaleString()}`;
      const avgDelta = Math.round(
        this.ratingHistory.reduce((sum, item) => sum + item.newRating - item.oldRating, 0) /
          this.ratingHistory.length
      );
      avgDeltaEl.textContent = `${avgDelta >= 0 ? '+' : ''}${avgDelta}`;
      avgDeltaEl.style.color = avgDelta >= 0 ? 'var(--green)' : 'var(--red)';
    } else {
      bestRankEl.textContent = '—';
      worstRankEl.textContent = '—';
      avgDeltaEl.textContent = '—';
    }

    this.renderer.drawChart(this.ratingHistory);
    this.renderer.renderDistBuckets(this.latestDistBuckets);

    return true;
  }
}
