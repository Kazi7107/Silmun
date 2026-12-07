// Silmun site behaviour. Plain JS, no framework.

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
// Only touch the DOM when markup changes, so entry animations don't replay every tick.
const setHTML = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } };

function track(event, props) {
  try { window.plausible?.(event, props ? { props } : undefined); } catch { /* never break the page */ }
}

const TICK = '<span class="tick" aria-hidden="true"><svg width="10" height="10" viewBox="0 0 10 10"><path d="M2 5.2 L4.2 7.2 L8 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';

/* One pause state for everything that moves (WCAG 2.2.2). */
const motion = { paused: false, subs: [] };

/* Run a ticking demo only while it is on screen and motion isn't paused. */
function whileVisible(el, start, stop) {
  let vis = !('IntersectionObserver' in window);
  const sync = () => (vis && !motion.paused ? start() : stop());
  motion.subs.push(sync);
  if (vis) return sync();
  new IntersectionObserver((es) => es.forEach((e) => { vis = e.isIntersecting; sync(); }), { threshold: 0.2 }).observe(el);
}

function initMotionToggle() {
  if (reduced) { document.documentElement.classList.add('reduced'); return; }
  const btns = $$('[data-motion-toggle]');
  const render = () => btns.forEach((b) => {
    b.setAttribute('aria-pressed', String(motion.paused));
    b.setAttribute('aria-label', motion.paused ? 'Play animations' : 'Pause animations');
    const l = $('[data-motion-label]', b); if (l) l.textContent = motion.paused ? 'Play' : 'Pause';
  });
  btns.forEach((b) => b.addEventListener('click', () => {
    motion.paused = !motion.paused;
    document.documentElement.classList.toggle('paused', motion.paused);
    motion.subs.forEach((f) => f());
    render();
  }));
  render();
}

/* ---------- Island nav (desktop): sliding blob + Agents panel ---------- */
function initIsland() {
  document.querySelectorAll('[data-island]').forEach((isl) => {
    const btn = isl.querySelector('[data-island-toggle]');
    const panel = isl.querySelector('.isl-panel');
    const links = isl.querySelector('.isl-links');
    const blob = isl.querySelector('.isl-blob');
    const isOpen = () => isl.hasAttribute('data-open');

    // The blob slides to the link you point at. On first show it jumps there, no slide.
    const move = (el) => {
      if (!blob) return;
      if (!el) return blob.removeAttribute('data-on');
      const jump = !blob.hasAttribute('data-on');
      if (jump) blob.style.transition = 'none';
      blob.style.setProperty('--x', `${el.offsetLeft}px`);
      blob.style.setProperty('--w', `${el.offsetWidth}px`);
      if (jump) {
        void blob.offsetWidth;
        blob.style.transition = '';
      }
      blob.setAttribute('data-on', '');
    };

    if (links) {
      links.querySelectorAll('.isl-link').forEach((el) => {
        el.addEventListener('mouseenter', () => move(el));
        el.addEventListener('focus', () => move(el));
      });
      links.addEventListener('mouseleave', () => move(isOpen() ? btn : null));
      links.addEventListener('focusout', (e) => {
        if (!links.contains(e.relatedTarget)) move(isOpen() ? btn : null);
      });
    }

    if (!btn || !panel) return;
    const set = (open) => {
      isl.toggleAttribute('data-open', open);
      btn.setAttribute('aria-expanded', String(open));
      panel.inert = !open;
      if (open) move(btn);
      else if (!links?.matches(':hover') && !links?.contains(document.activeElement)) move(null);
    };
    set(false);

    btn.addEventListener('click', () => set(!isOpen()));
    document.addEventListener('click', (e) => {
      if (isOpen() && !isl.contains(e.target)) set(false);
    });
    isl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen()) {
        set(false);
        btn.focus();
      }
    });
    isl.addEventListener('focusout', (e) => {
      if (isOpen() && !isl.contains(e.relatedTarget)) set(false);
    });
  });
}

/* ---------- Full-screen menu (mobile) ---------- */
function initMenu() {
  const menu = document.querySelector('[data-menu]');
  const openBtn = document.querySelector('[data-menu-open]');
  if (!menu || !openBtn) return;

  const focusables = () =>
    Array.from(menu.querySelectorAll('a[href], button:not([disabled])'));

  // Closing plays a short shrink-back-into-the-pill animation first (only when motion is on).
  let closeTimer = 0;
  const set = (open) => {
    window.clearTimeout(closeTimer);
    openBtn.setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('menu-open', open);
    if (open) {
      menu.removeAttribute('data-closing');
      menu.hidden = false;
      (menu.querySelector('[data-menu-close]') || focusables()[0])?.focus();
      return;
    }
    if (menu.hidden) return;
    const done = () => {
      menu.hidden = true;
      menu.removeAttribute('data-closing');
    };
    if (document.documentElement.classList.contains('mo')) {
      menu.setAttribute('data-closing', '');
      closeTimer = window.setTimeout(done, 300);
    } else done();
    openBtn.focus();
  };

  openBtn.addEventListener('click', () => set(true));
  menu.querySelectorAll('[data-menu-close]').forEach((el) => el.addEventListener('click', () => set(false)));
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') set(false);
    if (e.key !== 'Tab') return;
    const f = focusables();
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
  // Close if the viewport grows past the mobile breakpoint while open.
  window.matchMedia('(min-width: 861px)').addEventListener('change', (mq) => {
    if (mq.matches && !menu.hidden) set(false);
  });
}

/* ---------- Reveal on scroll ---------- */
function initReveal() {
  const els = $$('[data-reveal]');
  if (!document.documentElement.classList.contains('mo') || !('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('in'));
    return;
  }
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach((el) => io.observe(el));
}

/* The secondary demo button ("Change group", "Edit draft") must not approve.
   It holds the demo where it is and says what the real button would do. */
function showAltNote(btn, text) {
  const host = btn.closest('.prop, .node.ask') || btn.parentElement;
  let note = $('.alt-note', host);
  if (!note) {
    note = document.createElement('p');
    note.className = 'alt-note';
    note.setAttribute('role', 'status');
    host.appendChild(note);
  }
  note.hidden = false;
  note.textContent = text;
}
function hideAltNote(root) { $$('.alt-note', root).forEach((n) => { n.hidden = true; }); }

/* ---------- Hero record demo (Home, Catalog) ---------- */
const SCENS = {
  sec: {
    crumb: 'Vulnerability Response / Vulnerable Items / VIT0041187', agent: 'Vulnerability agent', table: 'sn_vul_vulnerable_item · VIT0041187', title: 'OpenSSH CVE-2024-6387 on lnx-pay-app-07',
    intro: 'No assignment rule matched this VI, so it has no assignment group. I traced ownership through the CMDB.',
    steps: ['Walked cmdb_rel_ci: lnx-pay-app-07 → Payments API (application service)', 'Resolved the support group on the application service: Linux Ops', 'Confirmed Linux Ops is active, with members and a manager to approve'],
    sum: '3 steps · 18s · evidence written to work notes',
    ask: 'Set assignment group to Linux Ops?', why: 'The CI has no support group. The application service it runs is supported by Linux Ops. Remediation target is in 7 days.',
    go: 'Approve', alt: 'Change group', altNote: 'Sample only. In your instance this opens the assignment group field so you can pick another group. Nothing is written until you approve.', after: 'Assignment group set to Linux Ops. Journaled on the VI.',
    f: [['Assignment group', '(empty)', 'Linux Ops'], ['Remediation target', 'Nov 14, 2026'], ['Risk rating', '1 · Critical'], ['State', 'Open', 'Under Investigation']],
  },
  cat: {
    crumb: 'Service Catalog / Requests / REQ0010442', agent: 'Catalog agent', table: 'sc_request · REQ0010442', title: 'Laptop for a new hire, MacBook or Dell',
    intro: 'No catalog item covers this request. I drafted one from the description.',
    steps: ['Parsed the description into 2 hardware options', 'Drafted 4 variables with types, help text and mandatory flags', 'Checked sc_cat_item in Hardware for an existing match'],
    sum: '3 steps · 12s · draft only, nothing written to sc_cat_item',
    ask: 'Create catalog item “New Hire Laptop” in Hardware?', why: '4 variables: 1 Select Box (2 choices), 1 mandatory Multi Line Text. No duplicate found.',
    go: 'Build Item', alt: 'Edit draft', altNote: 'Sample only. In your instance this opens the draft so you can change any variable before anything is built.', after: 'Catalog item created with its variables. The request is linked to it.',
    f: [['Catalog item', '(none)', 'New Hire Laptop'], ['Category', 'Hardware'], ['Requested for', 'J. Rivera'], ['State', 'Open', 'Closed Complete']],
  },
};

function initHeroDemo() {
  $$('[data-hero-demo]').forEach((root) => {
    const keys = root.dataset.heroDemo.split(',');
    const st = { i: 0, tick: reduced ? 6 : 0, ap: false };
    let timer = 0;
    const el = (n) => $(`[data-h="${n}"]`, root);
    const render = () => {
      const s = SCENS[keys[st.i]], t = st.tick, ap = st.ap;
      el('crumb').textContent = s.crumb;
      el('agent').textContent = s.agent;
      el('agent2').textContent = s.agent;
      el('table').textContent = s.table;
      el('title').textContent = s.title;
      el('intro').textContent = s.intro;
      const sc = el('state');
      sc.textContent = ap ? s.f[3][2] : s.f[3][1];
      sc.className = 'chip ' + (ap ? 'c-green' : 'c-grey');
      setHTML(el('fields'), s.f.map((f) => {
        let v = f[1], cls = '';
        if (f.length === 3) { if (ap) { v = f[2]; cls = 'set'; } else if (f[1][0] === '(') cls = 'empty'; }
        return `<div class="fld"><span class="k">${f[0]}</span><span class="v ${cls}">${v}</span></div>`;
      }).join(''));
      const nDone = Math.max(0, Math.min(3, t - 1));
      let steps = '';
      for (let k = 0; k < 3; k++) {
        if (k < nDone) steps += `<div class="step">${TICK}<span>${s.steps[k]}</span></div>`;
        else if (k === nDone && t >= 1 && nDone < 3) steps += `<div class="step"><span class="spin" aria-hidden="true"></span><span>${s.steps[k]}…</span></div>`;
      }
      setHTML(el('steps'), steps);
      el('sum').hidden = t < 5;
      el('sum').textContent = s.sum;
      const prop = el('prop');
      prop.hidden = t < 6;
      if (t >= 6) {
        el('ask').textContent = s.ask;
        el('why').textContent = s.why;
        const pc = el('pchip');
        pc.textContent = ap ? 'Approved' : 'Awaiting approval';
        pc.className = 'chip ' + (ap ? 'c-green' : 'c-amber');
        el('btns').hidden = ap;
        el('done').hidden = !ap;
        el('go').textContent = s.go;
        el('alt').textContent = s.alt;
        el('after').textContent = s.after;
      }
      $$('[data-pick]', root).forEach((b) => {
        const on = Number(b.dataset.pick) === st.i;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
    };
    const advance = () => {
      if (st.hold) return;
      const t = st.tick + 1;
      if (t === 10 && !st.ap) { st.tick = t; st.ap = true; }
      else if (t >= 16) { st.tick = 0; st.ap = false; st.i = (st.i + 1) % keys.length; hideAltNote(root); }
      else st.tick = t;
      render();
    };
    const start = () => { if (!reduced && !timer) timer = setInterval(advance, 800); };
    const stop = () => { clearInterval(timer); timer = 0; };
    $$('[data-pick]', root).forEach((b) => b.addEventListener('click', () => {
      st.i = Number(b.dataset.pick); st.tick = reduced ? 6 : 0; st.ap = false; st.hold = false; hideAltNote(root); render();
    }));
    $$('[data-alt]', root).forEach((b) => b.addEventListener('click', () => {
      st.hold = true;
      showAltNote(b, SCENS[keys[st.i]].altNote);
    }));
    $$('[data-approve]', root).forEach((b) => b.addEventListener('click', () => {
      st.hold = false; hideAltNote(root);
      st.ap = true; st.tick = Math.max(st.tick, 10); render();
      const live = el('live'); if (live) live.textContent = 'Approved. ' + SCENS[keys[st.i]].after;
    }));
    render();
    whileVisible(root, start, stop);
  });
}

/* ---------- Home use-case tabs ---------- */
const HOME_UCS = [
  { tab: 'Empty assignment group', mod: 'Vulnerability Response', title: 'Fill the empty assignment group.', desc: 'When no assignment rule matches, it walks the CMDB relationship path from the CI to its application service and proposes the assignment group for approval.', agent: 'Vulnerability agent', rec: 'VIT0041187', steps: ['Walked cmdb_rel_ci from the CI to its application service', 'Resolved the service’s support group', 'Checked the group is active'], ask: 'Set assignment group to Linux Ops?', link: 'See all 5 Vulnerability Remediation use cases', href: 'security-operations.html#usecases' },
  { tab: 'Remediate unclassed hardware', mod: 'Vulnerability Response', title: 'Resolve Unclassed Hardware CIs.', desc: 'When a scanner asset fails every CI lookup rule, the IRE files it under Unclassed Hardware with no owner. It finds the real CI, or proposes the right class and support group.', agent: 'Vulnerability agent', rec: 'CI 10.4.18.22', steps: ['Searched for an existing CI by MAC and hostname: none', 'Fingerprinted ports and SNMP banner as a Cisco switch', 'Proposed class IP Switch, support group Network Ops'], ask: 'Reclassify to IP Switch, support group Network Ops?', link: 'See the Vulnerability Remediation agent', href: 'security-operations.html' },
  { tab: 'Build a catalog item', mod: 'Service Catalog', title: 'Description in, catalog item out.', desc: 'Describe the item in a sentence. It drafts the catalog item and its variables, with types, choices, help text and mandatory flags, for you to review.', agent: 'Catalog agent', rec: 'REQ0010442', steps: ['Parsed the options into a Select Box', 'Added help text and mandatory flags', 'Checked sc_cat_item for duplicates'], ask: 'Create “New Hire Laptop” in Hardware?', link: 'See the Catalog Automation agent', href: 'catalog-automation.html' },
  { tab: 'Catch duplicates', mod: 'Service Catalog', title: 'Stop catalog sprawl.', desc: 'Before it creates anything, it searches existing catalog items in the category for one that already covers the request.', agent: 'Catalog agent', rec: 'REQ0010471', steps: ['Searched active catalog items in Hardware', 'Matched “Office Chair · Standard”', 'Pointed the request at the existing item'], ask: 'Use the existing catalog item instead?', link: 'See the Catalog Automation agent', href: 'catalog-automation.html' },
];

function initTabs() {
  $$('[data-uc-tabs]').forEach((root) => {
    const tabs = $$('[role="tab"]', root);
    const panel = $('[role="tabpanel"]', root);
    const pick = (i, focus) => {
      const u = HOME_UCS[i];
      tabs.forEach((t, k) => { t.setAttribute('aria-selected', String(k === i)); t.tabIndex = k === i ? 0 : -1; });
      if (focus) tabs[i].focus();
      panel.setAttribute('aria-labelledby', tabs[i].id);
      panel.innerHTML = `
        <div class="l fade"><span class="chip c-mint" style="align-self:flex-start">${u.mod}</span><h3 class="h3">${u.title}</h3><p>${u.desc}</p><a href="${u.href}">${u.link} →</a></div>
        <div class="r fade"><div class="msg"><span class="av av-agent" aria-hidden="true">AI</span><div class="msg-body">
          <span style="font-size:14px"><b>${u.agent}</b> <span style="color:var(--dim)">· work note on ${u.rec}</span></span>
          <div class="steps">${u.steps.map((s) => `<div class="step">${TICK}<span>${s}</span></div>`).join('')}</div>
          <div class="prop" style="padding:12px 14px"><div class="prop-h"><b style="font-size:14px">${u.ask}</b><span class="chip c-amber">Awaiting approval</span></div></div>
        </div></div></div>`;
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => pick(i));
      t.addEventListener('keydown', (e) => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (d) { e.preventDefault(); pick((i + d + tabs.length) % tabs.length, true); }
        if (e.key === 'Home') { e.preventDefault(); pick(0, true); }
        if (e.key === 'End') { e.preventDefault(); pick(tabs.length - 1, true); }
      });
    });
  });
}

/* ---------- SecOps hero trace demo ---------- */
function initTrace() {
  $$('[data-trace-demo]').forEach((root) => {
    const st = { tick: reduced ? 4 : 0, ap: false };
    let timer = 0;
    const el = (n) => $(`[data-t="${n}"]`, root);
    const TR = [
      { ic: 'CI', k: 'cmdb_ci_linux_server', v: 'lnx-pay-app-07 · support group empty' },
      { ic: 'SVC', k: 'Depends on::Used by · application service', v: 'Payments API' },
      { ic: 'GRP', k: 'Application service · support group', v: 'Linux Ops' },
    ];
    const render = () => {
      const t = st.tick, ap = st.ap;
      const shown = Math.max(0, Math.min(3, t));
      setHTML(el('trace'), TR.slice(0, shown).map((x, i) =>
        `${i ? '<span class="wire" aria-hidden="true"></span>' : ''}<div class="node ${i === shown - 1 && !ap ? 'hit' : ''}"><span class="ic">${x.ic}</span><span class="kv"><small>${x.k}</small><span>${x.v}</span></span></div>`).join(''));
      const notes = [['SYS', 'Qualys scan import · VI created · no assignment rule matched']];
      if (t >= 3) notes.push(['AI', 'Vulnerability agent · ownership traced via cmdb_rel_ci (2 hops)']);
      if (ap) notes.push(['YOU', 'Approved · assignment group set to Linux Ops']);
      setHTML(el('notes'), notes.map((n) => `<div class="node"><span class="ic">${n[0]}</span><span>${n[1]}</span></div>`).join(''));
      const tile = (n, val) => { const e = el(n); e.className = 'tile ' + (ap ? 'set' : (val ? '' : 'empty')); };
      tile('group'); tile('fix', true); tile('stfld', true);
      el('groupv').textContent = ap ? 'Linux Ops' : '(empty)';
      el('fixv').textContent = 'Nov 14, 2026';
      $$('[data-t="state"]', root).forEach((e) => { e.textContent = ap ? 'Under Investigation' : 'Open'; });
      el('statechip').className = 'chip ' + (ap ? 'c-green' : 'c-grey');
      const pc = el('pchip');
      pc.textContent = ap ? 'Approved' : (t >= 4 ? 'Awaiting approval' : 'Investigating');
      pc.className = 'chip ' + (ap ? 'c-green' : (t >= 4 ? 'c-amber' : 'c-mint'));
      el('ask').hidden = t < 4;
      el('btns').hidden = ap;
      el('done').hidden = !ap;
    };
    const advance = () => {
      if (st.hold) return;
      const t = st.tick + 1;
      if (t === 9 && !st.ap) { st.tick = t; st.ap = true; }
      else if (t >= 15) { st.tick = 0; st.ap = false; hideAltNote(root); }
      else st.tick = t;
      render();
    };
    const start = () => { if (!reduced && !timer) timer = setInterval(advance, 850); };
    const stop = () => { clearInterval(timer); timer = 0; };
    $$('[data-alt]', root).forEach((b) => b.addEventListener('click', () => {
      st.hold = true;
      showAltNote(b, b.dataset.altNote);
    }));
    $$('[data-approve]', root).forEach((b) => b.addEventListener('click', () => {
      st.hold = false; hideAltNote(root);
      st.ap = true; st.tick = Math.max(st.tick, 9); render();
      el('live').textContent = 'Approved. Assignment group set to Linux Ops.';
    }));
    el('replay').addEventListener('click', () => { st.tick = 0; st.ap = false; st.hold = false; hideAltNote(root); render(); stop(); start(); });
    render();
    whileVisible(root, start, stop);
  });
}

/* ---------- Use-case data (agent pages) ---------- */
const GRIDS = {
  secops: [
    { name: 'Empty assignment group', video: 'media/empty-assignment-group.mp4', short: 'No assignment rule matched. Resolves the assignment group from the CMDB.', plan: 'Essential', long: 'The VI came in from a scan import, no assignment rule matched, and the CI has no support group, so the item sits unassigned and the remediation target clock is already running. The agent walks the CMDB relationship path from the CI to the application service it supports and takes ownership from there.', steps: ['Walks cmdb_rel_ci from the CI to its application service', 'Resolves the support group on the service (or its service offering)', 'Checks the group is active and flags how much of the remediation target is left'], approve: 'the assignment group.', recs: ['sn_vul_vulnerable_item', 'cmdb_ci', 'cmdb_rel_ci', 'sys_user_group'] },
    { name: 'Split remediation task', video: 'media/split-remediation-task.mp4', short: 'Sequences cross-team remediation tasks by CI dependency.', plan: 'Enterprise', long: 'Your remediation task rules already split one vulnerability into a task per assignment group: database, app tier, load balancer. Nothing orders them, so the app team patches before the database is ready and both changes fail. The agent reads the CI relationships between the tasks and proposes the order and the linked change requests.', steps: ['Reads the remediation tasks your task rules created for the vulnerability', 'Maps upstream/downstream dependencies between their CIs in cmdb_rel_ci', 'Proposes the sequence and a linked change request per task'], approve: 'the sequence and the change requests before any are raised.', recs: ['sn_vul_remediation_task', 'cmdb_rel_ci', 'change_request'] },
    { name: 'Suggest CI', video: '', short: 'Catches VIs a lookup rule attached to the wrong CI.', plan: 'Pro', long: 'A CI lookup rule matched the scanner’s discovered item on IP address, but that address was reassigned by DHCP. Now the VIs sit on the wrong CI and route to the wrong team. The agent compares the discovered item’s hostname, FQDN and MAC with the matched CI and finds the right one.', steps: ['Compares the discovered item’s hostname, FQDN and MAC with the matched CI', 'Finds the CI that actually matches, and when it was last discovered', 'Proposes re-pointing the discovered item, and flags the lookup rule order'], approve: 'the re-match before the VIs move.', recs: ['Discovered item', 'cmdb_ci', 'CI lookup rules'] },
    { name: 'Remediate unclassed hardware', video: 'media/remediate-unclassed-hardware.mp4', short: 'Resolves CIs the IRE filed under Unclassed Hardware.', plan: 'Essential', long: 'The scanner asset failed every CI lookup rule (host ID, FQDN, NetBIOS, IP), so the IRE created a new CI in the Unclassed Hardware class. It has no support group, so its VIs have no owner, and it is often a duplicate of a CI you already have. The agent finds the real CI, or works out what the device is.', steps: ['Searches for an existing CI by MAC address, serial number and hostname', 'If none, fingerprints OS, open ports and banners to a CI class', 'Proposes merging into the existing CI, or reclassifying with a support group'], approve: 're-pointing the VIs to the existing CI, or the reclassification and support group.', recs: ['cmdb_ci_unclassed_hardware', 'Discovered item', 'cmdb_ci'] },
    { name: 'Summarization', video: 'media/summarization.mp4', short: 'Turns a vulnerability or remediation task into one readable summary.', plan: 'Pro', long: 'Understanding one finding means reading every field and work note on the record. Select Summarize and the agent writes a structured overview of what is documented: risk and impact, the affected asset or component, remediation guidance and recent progress, with the next action. It works on four record types: Remediation Task, Application Remediation Task, Vulnerable Item and Application Vulnerable Item.', steps: ['Reads the record’s fields, risk details and recent work notes', 'Writes a structured summary: risk and impact, affected asset, remediation and progress', 'Shows it in a summary card on the record to copy, regenerate or collapse'], approve: 'nothing. It only reads: it never changes the record, accepts risk or closes a vulnerability. You decide what to do with the summary.', recs: ['Remediation Task', 'Application Remediation Task', 'Vulnerable Item', 'Application Vulnerable Item'] },
  ],
};

/* Muted demo video inside a .mframe. Plays while in view, pauses out of view, and never
   autoplays when motion is paused (site toggle) or reduced. The pause/play buttons are the
   user's override. Returns { el, setSource, seek }. */
function mediaFrame(frame, { onEnd, onTick } = {}) {
  const v = $('video', frame), ctl = $('.mf-ctl', frame), big = $('.mf-big', frame);
  const st = { inView: false, user: null, failed: false, hasSrc: !!v.getAttribute('src'), raf: 0 };
  const blocked = () => st.user === 'pause' || (st.user !== 'play' && (reduced || motion.paused || st.failed));
  const tick = () => { onTick?.(v.currentTime, v.duration); if (!v.paused && !v.ended) st.raf = requestAnimationFrame(tick); };
  // Fullscreen button (created here so both pages share one markup). Element fullscreen keeps our controls
  // visible; iOS Safari only supports video fullscreen, so fall back to that.
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  const canFs = !!(frame.requestFullscreen || frame.webkitRequestFullscreen || v.webkitEnterFullscreen);
  const FS_IN = '<svg class="i-expand" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const FS_OUT = '<svg class="i-collapse" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v4a1 1 0 0 1-1 1H4M20 9h-4a1 1 0 0 1-1-1V4M15 20v-4a1 1 0 0 1 1-1h4M4 15h4a1 1 0 0 1 1 1v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  let fs = null;
  if (canFs) {
    fs = document.createElement('button');
    fs.type = 'button'; fs.className = 'mf-ctl mf-fs'; fs.hidden = true;
    fs.setAttribute('aria-pressed', 'false'); fs.setAttribute('aria-label', 'Enter full screen');
    fs.innerHTML = FS_IN + FS_OUT;
    frame.appendChild(fs);
  }
  const isFs = () => fsEl() === frame || !!v.webkitDisplayingFullscreen;
  const toggleFs = () => {
    if (isFs()) {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (fsEl() && ex) { const r = ex.call(document); if (r && r.catch) r.catch(() => {}); }
      else if (v.webkitExitFullscreen) v.webkitExitFullscreen();
      return;
    }
    const rq = frame.requestFullscreen || frame.webkitRequestFullscreen;
    if (rq) { const r = rq.call(frame); if (r && r.catch) r.catch(() => { if (v.webkitEnterFullscreen) try { v.webkitEnterFullscreen(); } catch (e) {} }); }
    else if (v.webkitEnterFullscreen) try { v.webkitEnterFullscreen(); } catch (e) {}
  };
  const renderFs = () => {
    if (!fs) return;
    const on = isFs();
    fs.setAttribute('aria-pressed', String(on));
    fs.setAttribute('aria-label', on ? 'Exit full screen' : 'Enter full screen');
    frame.classList.toggle('is-fs', fsEl() === frame);
  };
  fs?.addEventListener('click', toggleFs);
  v.addEventListener('dblclick', toggleFs);
  ['fullscreenchange', 'webkitfullscreenchange'].forEach((n) => document.addEventListener(n, renderFs));
  v.addEventListener('webkitbeginfullscreen', renderFs);
  v.addEventListener('webkitendfullscreen', renderFs);
  const render = () => {
    const b = blocked(), live = st.hasSrc && !frame.classList.contains('is-error');
    if (fs) fs.hidden = !live;
    if (ctl) { ctl.hidden = !live; ctl.setAttribute('aria-pressed', String(b)); ctl.setAttribute('aria-label', b ? 'Play video' : 'Pause video'); }
    if (big) big.hidden = !(live && b);
  };
  const sync = () => {
    render();
    if (!st.hasSrc) return;
    if (st.inView && !document.hidden && !blocked()) {
      const p = v.play();
      if (p && p.catch) p.catch((e) => { if (e && e.name === 'NotAllowedError') { st.failed = true; render(); } });
    } else v.pause();
  };
  const toggle = () => { st.user = blocked() ? 'play' : 'pause'; st.failed = false; sync(); };
  ctl?.addEventListener('click', toggle);
  big?.addEventListener('click', toggle);
  v.addEventListener('playing', () => { cancelAnimationFrame(st.raf); tick(); });
  v.addEventListener('pause', () => cancelAnimationFrame(st.raf));
  v.addEventListener('timeupdate', () => onTick?.(v.currentTime, v.duration));
  v.addEventListener('seeked', () => onTick?.(v.currentTime, v.duration));
  v.addEventListener('ended', () => { onTick?.(v.duration, v.duration); onEnd?.(); });
  v.addEventListener('error', () => { if (st.hasSrc) { frame.classList.add('is-error'); render(); } });
  motion.subs.push(() => { st.user = null; st.failed = false; sync(); });
  document.addEventListener('visibilitychange', sync);
  if ('IntersectionObserver' in window) new IntersectionObserver((es) => es.forEach((e) => { st.inView = e.isIntersecting; sync(); }), { threshold: 0.35 }).observe(frame);
  else st.inView = true;
  render();
  return {
    el: v,
    // src null = nothing to play (a static panel is showing). Only the active clip is ever loaded.
    setSource(src, poster) {
      st.user = null; st.failed = false; st.hasSrc = !!src;
      frame.classList.toggle('is-error', false);
      v.pause();
      if (src) { v.poster = poster || ''; v.src = src; v.load(); }
      else { v.removeAttribute('src'); v.removeAttribute('poster'); v.load(); }
      v.hidden = !src;
      sync();
    },
    seek(t) {
      st.user = 'play'; st.failed = false;
      const go = () => { v.currentTime = t; };
      if (v.readyState > 0) go(); else v.addEventListener('loadedmetadata', go, { once: true });
      sync();
    },
  };
}

const posterOf = (src) => src.replace(/\.mp4$/, '.jpg');

/* ---------- Use-case player (agent pages) ---------- */
function initGrid() {
  $$('[data-uc-grid]').forEach((root) => {
    const data = GRIDS[root.dataset.ucGrid];
    const rows = $$('.ucr', root);
    const d = $('[data-detail]', root);
    const frame = $('[data-mframe]', root);
    const panel = $('.mf-panel', frame);
    let cur = 0, pinned = false;
    // Auto-advance goes to the next use case that has a video (wrapping); the no-video one is skipped.
    const next = () => { for (let k = 1; k <= data.length; k++) { const j = (cur + k) % data.length; if (data[j].video) return j; } return cur; };
    const prog = (t, dur) => { const r = rows[cur] && $('.prog i', rows[cur]); if (r) r.style.setProperty('--p', dur > 0 ? String(Math.min(1, t / dur)) : '0'); };
    const trace = (u) => `<div class="trace" role="img" aria-label="${u.name}: ${u.steps.join('. ')}">${u.steps.map((s, k) => `${k ? `<span class="wire" aria-hidden="true" style="--i:${k}"></span>` : ''}<div class="node${k === u.steps.length - 1 ? ' hit' : ''}" style="--i:${k}"><span class="ic">${['MAP', 'FIND', 'FIX'][k] || ''}</span><span class="kv"><span>${s}</span></span></div>`).join('')}</div><p class="mf-note">Recording coming soon</p>`;
    const player = mediaFrame(frame, { onTick: (t, dur) => prog(t, dur), onEnd: () => { if (!pinned) pick(next(), false); } });
    function pick(i, byUser) {
      cur = i;
      if (byUser) pinned = true;
      const u = data[i];
      rows.forEach((b, k) => { b.setAttribute('aria-pressed', String(k === i)); $('.prog i', b).style.setProperty('--p', '0'); });
      const row = rows[i], strip = row.parentElement;
      if (strip.scrollWidth > strip.clientWidth && innerWidth < 1000) strip.scrollTo({ left: row.offsetLeft - (strip.clientWidth - row.offsetWidth) / 2, behavior: reduced ? 'auto' : 'smooth' });
      const hasSide = u.approve || u.recs.length;
      d.innerHTML = `
        <div class="ucd-h fade"><h3 class="h3">${u.name}</h3><span class="chip c-grey">${u.plan} plan</span></div>
        <p class="fade">${u.long}</p>
        ${u.steps.length || hasSide ? `<div class="ucd-cols fade${u.steps.length && hasSide ? ' two' : ''}">
          ${u.steps.length ? `<div>${u.steps.map((s, k) => `<div class="dstep"><span class="k">0${k + 1}</span><span>${s}</span></div>`).join('')}</div>` : ''}
          ${hasSide ? `<div class="ucd-side">
            ${u.approve ? `<div class="youok"><b>You approve:</b> ${u.approve}</div>` : ''}
            ${u.recs.length ? `<div class="recs"><span>Tables it touches</span>${u.recs.map((r) => `<span class="chip c-grey">${r}</span>`).join('')}</div>` : ''}
          </div>` : ''}
        </div>` : ''}`;
      player.el.setAttribute('aria-label', `${u.name}: silent screen recording`);
      if (u.video) { panel.hidden = true; panel.innerHTML = ''; player.el.loop = pinned; player.setSource(u.video, posterOf(u.video)); }
      else { panel.hidden = false; panel.innerHTML = trace(u); player.setSource(null); }
    }
    rows.forEach((b, i) => {
      b.classList.toggle('nov', !data[i].video);
      b.addEventListener('click', () => pick(i, true));
      b.addEventListener('keydown', (e) => {
        const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: rows.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        rows[(to + rows.length) % rows.length].focus();
      });
    });
    // The static HTML already shows the first use case: attach its clip lazily without re-rendering.
    player.el.loop = false;
    player.setSource(data[0].video, posterOf(data[0].video));
  });
}

/* ---------- Demo video with chapters (catalog page) ---------- */
function initChapters() {
  $$('[data-chapters]').forEach((root) => {
    const frame = $('[data-mframe]', root);
    const chaps = $$('.pbtn[data-t]', root);
    // Chapter start times are read from data-t on each button (seconds).
    const mark = (t) => {
      let a = 0;
      chaps.forEach((b, k) => { if (t + 0.25 >= (Number(b.dataset.t) || 0)) a = k; });
      chaps.forEach((b, k) => { if (k === a) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    };
    const player = mediaFrame(frame, { onTick: (t) => mark(t) });
    chaps.forEach((b) => b.addEventListener('click', () => { const t = Number(b.dataset.t) || 0; player.seek(t); mark(t); }));
  });
}

/* ---------- Forms (Netlify Forms) ---------- */
function initForms() {
  $$('form[data-site-form]').forEach((form) => {
    const btn = $('button[type="submit"]', form);
    const label = $('[data-label]', btn);
    const status = $('[data-form-status]', form);
    const sentLabel = form.dataset.sentLabel || 'Sent. Thanks';
    const sentNote = form.dataset.sentNote || '';
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      btn.disabled = true;
      if (status) { status.textContent = ''; status.classList.remove('err'); }
      try {
        // Submissions go to Formspree (form.action), which emails them to support@silmuninc.com.
        const res = await fetch(form.action, {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: new FormData(form),
        });
        if (!res.ok) throw new Error(String(res.status));
        if (label) label.textContent = sentLabel;
        form.classList.add('sent');
        if (status) status.textContent = sentNote || sentLabel;
        track('Form submit', { form: form.getAttribute('name') || '' });
      } catch {
        btn.disabled = false;
        if (status) { status.classList.add('err'); status.textContent = 'That did not send. Please try again, or email support@silmuninc.com.'; }
      }
    });
  });
}

/* ---------- Analytics on CTA buttons (data-event, data-event-agent, data-event-plan) ---------- */
function initEvents() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-event]');
    if (el) track(el.dataset.event, { agent: el.dataset.eventAgent || '', plan: el.dataset.eventPlan || '', page: location.pathname });
  });
}

$$('[data-year]').forEach((el) => { el.textContent = String(new Date().getFullYear()); });
initMotionToggle();
initIsland();
initMenu();
initReveal();
initHeroDemo();
initTabs();
initTrace();
initGrid();
initChapters();
initForms();
initEvents();
