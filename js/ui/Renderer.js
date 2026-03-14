import { rankOf } from '../core/helpers.js';

const RANK_COLORS = {
  'rk-newbie': '#808080',
  'rk-pupil': '#008000',
  'rk-specialist': '#03a89e',
  'rk-expert': '#6666ff',
  'rk-candidate': '#aa00aa',
  'rk-master': '#ff8c00',
  'rk-gm': '#ff4444',
  'rk-lgm': '#cc0000'
};

export class Renderer {
  constructor(elements, options = {}) {
    this.elements = elements;
    this.latestStreakData = null;
    this.getCalendarWindowDays = options.getCalendarWindowDays;
    this.weakTagUrl = options.weakTagUrl;
    this.isBeginnerUser = false;
  }

  show(el) {
    el.classList.remove('hidden');
  }

  hide(el) {
    el.classList.add('hidden');
  }

  clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  setBeginnerMode(isBeginner) {
    this.isBeginnerUser = isBeginner;
  }

  renderCppSnippet(user, problem, weakTags = []) {
    const { cppHandleEl, cppRatingEl, cppTagsEl, cppUrlEl } = this.elements;
    if (!cppHandleEl || !cppRatingEl || !cppTagsEl || !cppUrlEl) return;

    const handle = user?.handle || 'tourist';
    const rating = user?.rating ?? 1700;
    const tags = weakTags.slice(0, 2).map((weakTag) => `"${weakTag.tag}"`);

    cppHandleEl.textContent = handle;
    cppRatingEl.textContent = String(rating);
    cppTagsEl.textContent = tags.length ? tags.join(', ') : '"implementation"';

    const url = problem
      ? `https://codeforces.com/problemset/problem/${problem.contestId}/${problem.index}`
      : 'pending...';

    cppUrlEl.textContent = url;
    cppUrlEl.href = problem ? url : '#';
  }

  renderProfile(user) {
    const { avatarImg, rankBadge, handleDisplay, countryEl, ratingEl, maxRatingEl } = this.elements;

    avatarImg.src = user.titlePhoto || 'https://userpic.codeforces.org/no-avatar.jpg';
    avatarImg.alt = `${user.handle} avatar`;
    handleDisplay.textContent = `@${user.handle}`;
    countryEl.textContent = user.country || '';
    ratingEl.textContent = user.rating ?? '—';
    maxRatingEl.textContent = user.maxRating ?? (user.rating ?? '—');

    const rank = rankOf(user.rating);
    rankBadge.textContent = rank.name;
    rankBadge.className = 'rank-badge mono';

    rankBadge.style.color = RANK_COLORS[rank.cls] || '#aaa';
    rankBadge.style.borderColor = `${RANK_COLORS[rank.cls] || '#aaa'}44`;

    handleDisplay.style.color = RANK_COLORS[rank.cls] || 'var(--text)';
    ratingEl.style.color = RANK_COLORS[rank.cls] || 'var(--text)';
    maxRatingEl.style.color = RANK_COLORS[rank.cls] || 'var(--text)';
  }

  renderDelta(history) {
    const { lastDeltaEl } = this.elements;
    if (!history.length) {
      lastDeltaEl.textContent = '—';
      return;
    }

    const last = history[history.length - 1];
    const delta = last.newRating - last.oldRating;
    lastDeltaEl.textContent = `${delta >= 0 ? '+' : ''}${delta}`;
    lastDeltaEl.style.color = delta >= 0 ? 'var(--green)' : 'var(--red)';
  }

  renderStreak(streakData) {
    this.latestStreakData = streakData;

    const { curStreakEl, maxStreakEl, activeDaysEl, calendarEl, streakWindowMetaEl } = this.elements;
    curStreakEl.textContent = streakData.streak;
    maxStreakEl.textContent = streakData.maxStreak;
    activeDaysEl.textContent = streakData.activeDays;

    curStreakEl.style.color =
      streakData.streak >= 7 ? 'var(--amber)' : streakData.streak >= 3 ? 'var(--green)' : 'var(--text)';

    this.clear(calendarEl);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = this.getCalendarWindowDays();
    if (streakWindowMetaEl) streakWindowMetaEl.textContent = `last ${days} days`;

    for (let i = days - 1; i >= 0; i -= 1) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      const key = date.toISOString().slice(0, 10);
      const count = streakData.byDay.get(key) || 0;
      const level = count >= 6 ? 3 : count >= 3 ? 2 : count >= 1 ? 1 : 0;
      const cell = document.createElement('div');
      cell.className = `cal-day l${level}`;

      const label = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', weekday: 'short' });
      cell.title = `${label} · ${count} sub${count !== 1 ? 's' : ''}`;
      calendarEl.appendChild(cell);
    }
  }

  renderSuggestion(suggestion, weakTags) {
    const { problemArea, weakTagsEl } = this.elements;
    this.clear(problemArea);

    const problem = suggestion?.problem || null;
    if (!problem) {
      const paragraph = document.createElement('p');
      paragraph.className = 'empty-state';
      paragraph.textContent = 'No unsolved problem found in your range.';
      problemArea.appendChild(paragraph);
    } else {
      const card = document.createElement('div');
      card.className = 'prob-card';

      const top = document.createElement('div');
      top.className = 'prob-top';

      const link = document.createElement('a');
      link.className = 'prob-name';
      link.href = `https://codeforces.com/problemset/problem/${problem.contestId}/${problem.index}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = `${problem.contestId}${problem.index}. ${problem.name}`;

      const ratingSpan = document.createElement('span');
      ratingSpan.className = 'prob-rating';
      ratingSpan.textContent = problem.rating;
      const rank = rankOf(problem.rating);
      ratingSpan.style.color = RANK_COLORS[rank.cls] || 'var(--text-muted)';
      ratingSpan.style.borderColor = `${RANK_COLORS[rank.cls] || '#888'}50`;

      top.append(link, ratingSpan);

      const tagsDiv = document.createElement('div');
      tagsDiv.className = 'prob-tags';
      (problem.tags || []).slice(0, 5).forEach((tag) => {
        const span = document.createElement('span');
        span.className = 'tag';
        span.textContent = tag;
        tagsDiv.appendChild(span);
      });

      const reasonList = document.createElement('ul');
      reasonList.className = 'prob-reasons';
      (suggestion?.reasons || []).forEach((reason) => {
        const item = document.createElement('li');
        item.className = 'prob-reason';
        item.textContent = reason;
        reasonList.appendChild(item);
      });

      card.append(top, tagsDiv, reasonList);
      problemArea.appendChild(card);
    }

    this.clear(weakTagsEl);
    if (weakTags.length) {
      weakTags.forEach((weakTag) => {
        const link = document.createElement('a');
        link.className = 'tag weak weak-link';
        link.href = this.weakTagUrl(weakTag.tag);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = `${weakTag.tag} (${weakTag.failedPct}% failed)`;
        link.title = `Open ${weakTag.tag} problems sorted easy to hard`;
        weakTagsEl.appendChild(link);
      });
    } else {
      const span = document.createElement('span');
      span.style.cssText = 'font-size:11px;color:var(--text-dim)';
      span.textContent = this.isBeginnerUser
        ? 'No submission history yet. Start with beginner problems to build weak-area signals.'
        : 'No notable weak areas detected yet.';
      weakTagsEl.appendChild(span);
    }
  }

  renderDistBuckets(buckets) {
    const { barsEl } = this.elements;
    const safeBuckets = Array.isArray(buckets) ? buckets : [];
    const max = Math.max(1, ...safeBuckets.map((bucket) => bucket.count || 0));

    this.clear(barsEl);
    safeBuckets.forEach((bucket) => {
      if ((bucket.count || 0) === 0 && bucket.r > 2400) return;

      const row = document.createElement('div');
      row.className = 'bar-row';

      const label = document.createElement('div');
      label.className = 'bar-lbl mono';
      label.textContent = bucket.r;

      const track = document.createElement('div');
      track.className = 'bar-track';

      const fill = document.createElement('div');
      fill.className = 'bar-fill';
      setTimeout(() => {
        fill.style.width = `${Math.round(((bucket.count || 0) / max) * 100)}%`;
      }, 40);

      track.appendChild(fill);

      const count = document.createElement('div');
      count.className = 'bar-cnt mono';
      count.textContent = bucket.count || 0;

      row.append(label, track, count);
      barsEl.appendChild(row);
    });
  }

  drawChart(history) {
    const { ratingCanvas } = this.elements;
    const dpr = window.devicePixelRatio || 1;
    const width = ratingCanvas.clientWidth;
    const height = 220;

    ratingCanvas.width = width * dpr;
    ratingCanvas.height = height * dpr;

    const ctx = ratingCanvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    if (!history.length) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.font = '12px "JetBrains Mono"';
      ctx.fillText('no rated contests yet', 14, 30);
      return;
    }

    const ratings = history.map((item) => item.newRating);
    const minRating = Math.min(...ratings) - 80;
    const maxRating = Math.max(...ratings) + 80;
    const span = Math.max(200, maxRating - minRating);
    const pt = 10;
    const pb = 28;
    const pl = 10;
    const pr = 10;
    const innerWidth = width - pl - pr;
    const innerHeight = height - pt - pb;

    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const y = pt + (innerHeight * i) / 4;
      const value = Math.round(maxRating - (span * i) / 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.moveTo(pl, y);
      ctx.lineTo(width - pr, y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.font = '10px "JetBrains Mono"';
      ctx.textAlign = 'left';
      ctx.fillText(value, pl + 2, y - 3);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.font = '9.5px "JetBrains Mono"';
    const step = Math.max(1, Math.floor(history.length / 5));
    history.forEach((point, idx) => {
      if (idx % step !== 0 && idx !== history.length - 1) return;
      const x = pl + (innerWidth * idx) / Math.max(1, history.length - 1);
      const label = new Date(point.ratingUpdateTimeSeconds * 1000).toLocaleDateString('en-GB', {
        month: 'short',
        year: '2-digit'
      });
      ctx.textAlign = 'center';
      ctx.fillText(label, x, height - 4);
    });

    const toX = (idx) => pl + (innerWidth * idx) / Math.max(1, history.length - 1);
    const toY = (rating) => pt + innerHeight - ((rating - minRating) / span) * innerHeight;

    const gradient = ctx.createLinearGradient(0, pt, 0, pt + innerHeight);
    gradient.addColorStop(0, 'rgba(99,120,255,0.3)');
    gradient.addColorStop(1, 'rgba(99,120,255,0.02)');

    ctx.beginPath();
    history.forEach((point, idx) => {
      const x = toX(idx);
      const y = toY(point.newRating);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(toX(history.length - 1), pt + innerHeight);
    ctx.lineTo(toX(0), pt + innerHeight);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.lineWidth = 2;
    ctx.strokeStyle = '#6378ff';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    history.forEach((point, idx) => {
      const x = toX(idx);
      const y = toY(point.newRating);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    history.forEach((point, idx) => {
      const x = toX(idx);
      const y = toY(point.newRating);
      const up = point.newRating >= point.oldRating;
      ctx.beginPath();
      ctx.arc(x, y, history.length > 60 ? 2 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = up ? '#22c55e' : '#ef4444';
      ctx.fill();
    });

    const last = history[history.length - 1];
    const lastX = toX(history.length - 1);
    const lastY = toY(last.newRating);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 11px "JetBrains Mono"';
    ctx.textAlign = 'right';
    ctx.fillText(last.newRating, lastX - 6, Math.max(14, lastY - 7));
  }
}
