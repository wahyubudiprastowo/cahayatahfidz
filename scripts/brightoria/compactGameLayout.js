  // Injected inside the game closure: UI only, no renderer or movement changes.
  card.dataset.gamePanel = 'true';
  card.style.width = 'min(calc(100vw - 32px), 360px)';
  card.style.padding = '16px';
  card.style.maxHeight = 'calc(100dvh - 32px)';
  card.style.borderRadius = '20px';
  card.style.touchAction = 'pan-y';
  card.style.boxShadow = '0 8px 24px rgba(23,51,60,.16)';
  cardTitle.style.fontSize = '20px';
  cardTitle.style.lineHeight = '1.25';
  cardBody.style.fontSize = '13px';
  cardBody.style.lineHeight = '1.5';
  cardHint.style.display = 'none';

  var compactHelp = document.createElement('details');
  compactHelp.dataset.gameHelp = 'true';
  compactHelp.style.cssText = 'margin-top:10px;text-align:left;font-size:12px;color:#17333c';
  var compactSummary = document.createElement('summary');
  compactSummary.textContent = 'Cara bermain';
  compactSummary.style.cssText = 'min-height:44px;box-sizing:border-box;padding:12px 10px;cursor:pointer;border-radius:12px;background:rgba(25,133,118,.07);font-weight:700';
  compactHelp.appendChild(compactSummary);
  var compactExample = stepsEl.firstElementChild;
  if (compactExample) {
    card.insertBefore(compactExample, stepsEl);
    compactExample.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:10px;margin-top:10px;padding:7px 10px;border-radius:12px;background:rgba(148,23,55,.05)';
    if (compactExample.children[1]) compactExample.children[1].style.fontSize = '32px';
    if (compactExample.children[0]) compactExample.children[0].style.fontSize = '10px';
    if (compactExample.children[2]) compactExample.children[2].style.fontSize = '13px';
  }
  card.insertBefore(compactHelp, stepsEl);
  compactHelp.appendChild(stepsEl);
  stepsEl.style.marginTop = '8px';
  stepsEl.style.gap = '6px';
  for (var compactStep = 0; compactStep < stepsEl.children.length; compactStep++) {
    stepsEl.children[compactStep].style.fontSize = '12px';
    stepsEl.children[compactStep].style.width = '100%';
    stepsEl.children[compactStep].style.boxSizing = 'border-box';
  }
  for (var compactLevel = 0; compactLevel < levelBtns.length; compactLevel++) {
    var compactButton = levelBtns[compactLevel];
    compactButton.style.flex = '1 1 0';
    compactButton.style.minWidth = '0';
    compactButton.style.minHeight = '60px';
    compactButton.style.padding = '6px 4px';
    compactButton.style.borderWidth = '1px';
    compactButton.style.borderRadius = '12px';
    compactButton.children[0].style.fontSize = '10px';
    compactButton.children[1].style.fontSize = '11px';
    compactButton.children[2].style.fontSize = '14px';
    compactButton.children[3].style.display = 'none';
  }
  var compactAction = document.createElement('button');
  compactAction.type = 'button';
  compactAction.dataset.gameAction = 'true';
  compactAction.style.cssText = 'display:block;width:100%;min-height:44px;margin-top:12px;border:0;border-radius:12px;padding:11px 14px;background:#198576;color:#fffdf7;font:700 14px system-ui,sans-serif;cursor:pointer;touch-action:manipulation';
  card.appendChild(compactAction);
  compactAction.addEventListener('pointerdown', function (event) { event.stopPropagation(); });
  compactAction.addEventListener('click', function (event) {
    event.stopPropagation();
    compactAction.blur();
    if (paused) { paused = false; showPause(); }
    else if (phase !== 'playing' && canRestart()) startAfterCard();
  });
  var compactOriginalShowCard = showCard;
  function syncCompactPanel() {
    var titleVisible = phase === 'title';
    compactHelp.style.display = titleVisible ? 'block' : 'none';
    if (!titleVisible) compactHelp.open = false;
    if (compactExample) compactExample.style.display = titleVisible ? 'flex' : 'none';
    compactAction.textContent = paused ? 'Lanjutkan' : phase === 'won' && !roundPractice && levelNum < LEVELS.length ? 'Tingkat berikutnya' : phase === 'title' ? 'Mulai petualangan' : 'Main lagi';
    if (paused) cardBody.textContent = 'Ketuk Lanjutkan untuk kembali bermain.';
  }
  showCard = function (title, body, hint) {
    compactOriginalShowCard(title, body, hint);
    syncCompactPanel();
  };
  syncCompactPanel();
  toast.style.maxWidth = 'min(calc(100vw - 32px), 320px)';
  toast.style.fontSize = '12px';
  toast.style.fontWeight = '600';
  toast.style.lineHeight = '1.45';
  toast.style.padding = '9px 12px';
  toast.style.borderRadius = '12px';
  toast.style.borderWidth = '1px';
  toast.style.bottom = '16px';
  targetEl.style.maxWidth = 'calc(100vw - 32px)';
  targetEl.style.boxSizing = 'border-box';
  targetEl.style.padding = '6px 12px';
  targetEl.style.gap = '8px';
  targetEl.style.borderRadius = '16px';
  targetEl.style.borderWidth = '1px';
  targetEl.style.minHeight = '48px';
  targetLabelEl.style.fontSize = '10px';
  targetLabelEl.style.letterSpacing = '.04em';
  targetLabelEl.style.whiteSpace = 'nowrap';
  targetLetterEl.style.fontSize = 'clamp(28px, 7vw, 36px)';
  targetSayEl.style.fontSize = '12px';

  goalBar.dataset.gameGoal = 'true';
  targetEl.dataset.gameTarget = 'true';
  goalBar.style.top = '44px';
  goalBar.style.height = '4px';
  goalBar.style.width = '100px';
  goalTag.style.display = 'none';
  targetEl.style.top = '56px';

  practiceBtn.dataset.gamePractice = 'true';
  practiceBtn.setAttribute('aria-pressed', 'false');
  practiceBtn.style.minHeight = '44px';
  againBtn.dataset.gameRetry = 'true';
  againBtn.style.minHeight = '44px';
  hintBtn.dataset.gameHint = 'true';
  hintBtn.style.minHeight = '44px';
  hintBtn.style.touchAction = 'manipulation';
  timerEl.dataset.gameTimer = 'true';
  previewEl.style.pointerEvents = 'none';
  practiceBtn.addEventListener('click', function () {
    practiceBtn.setAttribute('aria-pressed', String(practice));
    syncCompactPanel();
  });
  // Measure the actual banner, including wrapped Arabic words, rather than font-relative offsets.
  hudStyle.textContent = '.hud-timer{top:var(--game-tools-top,120px)!important;right:auto!important;left:16px!important;font-size:14px!important;max-width:calc(50vw - 24px);box-sizing:border-box}.hud-hint{top:var(--game-tools-top,120px)!important;right:16px!important;font-size:12px!important;max-width:calc(50vw - 24px);box-sizing:border-box}';
  function positionCompactHud() {
    var rect = targetEl.getBoundingClientRect();
    hud.style.setProperty('--game-tools-top', Math.max(56, rect.bottom + 8) + 'px');
  }
  new ResizeObserver(positionCompactHud).observe(targetEl);
  window.addEventListener('resize', positionCompactHud);
  positionCompactHud();

  if (typeof comboEl !== 'undefined') {
    var compactStatus = document.createElement('div');
    compactStatus.dataset.gameStatus = 'true';
    compactStatus.style.cssText = 'position:absolute;left:16px;right:16px;top:calc(var(--game-tools-top,120px) + 52px);display:flex;justify-content:center;align-items:center;gap:8px;pointer-events:none';
    hud.appendChild(compactStatus);
    [comboEl, shieldEl].forEach(function (pill) {
      compactStatus.appendChild(pill);
      pill.style.position = 'static';
      pill.style.setProperty('transform', 'none', 'important');
      pill.style.fontSize = '11px';
      pill.style.padding = '6px 10px';
      pill.style.maxWidth = 'calc(50% - 4px)';
      pill.style.boxSizing = 'border-box';
      pill.style.letterSpacing = '.02em';
    });
    comboEl.dataset.gameCombo = 'true';
    shieldEl.dataset.gameShield = 'true';
  }
