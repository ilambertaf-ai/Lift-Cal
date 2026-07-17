(function () {
  "use strict";

  const STORAGE_KEY = "fitness-calendar-v1";
  const ACCENTS = {
    sage: { value: "#4f7d68", rgb: "79, 125, 104", strong: "#365c4b" },
    blue: { value: "#4f739e", rgb: "79, 115, 158", strong: "#36597f" },
    purple: { value: "#765d9e", rgb: "118, 93, 158", strong: "#59427d" },
    coral: { value: "#a85f59", rgb: "168, 95, 89", strong: "#84443f" },
    amber: { value: "#9a702d", rgb: "154, 112, 45", strong: "#75531d" }
  };
  const STATUS_LABELS = {
    scheduled: "Scheduled",
    completed: "Completed",
    partial: "Partially completed",
    missed: "Missed",
    recovery: "Recovery day"
  };

  let state = loadState();
  let activeView = "calendar";
  let calendarMode = "month";
  let calendarDate = startOfDay(new Date());
  let selectedDate = formatDateKey(new Date());
  let workoutDialogMode = "workout";
  let builderExercises = [];
  let exerciseCategory = "All";
  let exerciseSelectionCallback = null;
  let activeWorkoutId = null;
  let confirmCallback = null;
  let pendingAdjustment = null;

  const $ = function (selector, root) { return (root || document).querySelector(selector); };
  const $$ = function (selector, root) { return Array.from((root || document).querySelectorAll(selector)); };
  const uid = function (prefix) { return (prefix || "id") + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  const clone = function (value) { return JSON.parse(JSON.stringify(value)); };
  const escapeHTML = function (value) {
    return String(value == null ? "" : value).replace(/[&<>'"]/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character];
    });
  };
  const clamp = function (value, min, max) { return Math.min(max, Math.max(min, value)); };
  const number = function (value, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : (fallback == null ? 0 : fallback);
  };

  function loadState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (parsed && parsed.version === 1 && parsed.profiles) return parsed;
    } catch (error) {
      console.warn("Fitness Calendar could not read saved data.", error);
    }
    return { version: 1, activeProfileId: null, profiles: {} };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      showToast("This browser could not save your latest change. Export a backup if possible.");
      console.error(error);
    }
  }

  function activeProfile() {
    return state.activeProfileId ? state.profiles[state.activeProfileId] : null;
  }

  function makeProfile(name) {
    const id = uid("profile");
    const today = formatDateKey(new Date());
    return {
      id: id,
      name: name.trim(),
      createdAt: new Date().toISOString(),
      workouts: [],
      templates: seedTemplates(),
      goals: [{
        id: uid("goal"), name: "Build a consistent routine", category: "Consistency", startValue: 0,
        targetValue: 4, currentValue: 0, unit: "workouts/week", startDate: today,
        targetDate: addDaysKey(today, 42), exercise: "", notes: "A gentle starting goal. Edit or replace it anytime."
      }],
      sleep: [], food: [], records: [], reminders: [], customExercises: [],
      preferences: { theme: "system", accent: "sage" }
    };
  }

  function seedTemplates() {
    return [
      {
        id: uid("template"), name: "Full-body foundation", category: "Strength", notes: "A balanced starting session.",
        exercises: [
          plannedExercise("builtin-13", "Barbell Back Squat", 3, 5, 135),
          plannedExercise("builtin-1", "Barbell Bench Press", 3, 5, 95),
          plannedExercise("builtin-35", "Lat Pulldown", 3, 8, 70)
        ]
      },
      {
        id: uid("template"), name: "Upper-body strength", category: "Strength", notes: "Press, pull, and finish with shoulders.",
        exercises: [
          plannedExercise("builtin-1", "Barbell Bench Press", 5, 5, 135),
          plannedExercise("builtin-37", "Barbell Row", 4, 8, 95),
          plannedExercise("builtin-41", "Barbell Overhead Press", 3, 6, 65)
        ]
      },
      {
        id: uid("template"), name: "Mobility reset", category: "Mobility", notes: "Move gently and stay below pain.",
        exercises: [
          plannedExercise("builtin-89", "Easy Yoga Flow", 1, 0, 0, 15),
          plannedExercise("builtin-94", "Thoracic Rotation", 2, 8, 0),
          plannedExercise("builtin-95", "90/90 Hip Switch", 2, 8, 0)
        ]
      }
    ];
  }

  function plannedExercise(exerciseId, name, sets, reps, weight, duration) {
    return {
      id: uid("plan"), exerciseId: exerciseId, name: name, sets: sets || 1, reps: reps || 0,
      weight: weight || 0, duration: duration || 0, distance: 0, rest: 90, effort: 7, notes: "", actualSets: []
    };
  }

  function formatDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return year + "-" + month + "-" + day;
  }

  function parseDateKey(key) {
    const parts = String(key).split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function addDays(date, amount) {
    const result = new Date(date);
    result.setDate(result.getDate() + amount);
    return result;
  }

  function addDaysKey(key, amount) { return formatDateKey(addDays(parseDateKey(key), amount)); }
  function startOfDay(date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()); }
  function startOfWeek(date) { return addDays(startOfDay(date), -date.getDay()); }
  function sameDay(a, b) { return formatDateKey(a) === formatDateKey(b); }
  function dateLabel(key, options) { return parseDateKey(key).toLocaleDateString(undefined, options || { weekday: "long", month: "long", day: "numeric" }); }
  function timeLabel(value) {
    if (!value) return "Any time";
    const parts = value.split(":");
    return new Date(2000, 0, 1, Number(parts[0]), Number(parts[1])).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  function initials(name) {
    return String(name || "Fitness Calendar").trim().split(/\s+/).slice(0, 2).map(function (part) { return part.charAt(0); }).join("").toUpperCase() || "FC";
  }
  function formatNumber(value) { return Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 1 }); }

  function allExercises() {
    const profile = activeProfile();
    return (window.EXERCISES || []).concat(profile ? profile.customExercises || [] : []);
  }

  function findExercise(id) { return allExercises().find(function (exercise) { return exercise.id === id; }); }

  function init() {
    bindEvents();
    updateConnectivity();
    window.addEventListener("online", updateConnectivity);
    window.addEventListener("offline", updateConnectivity);
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
    }
    if (!activeProfile()) {
      setTimeout(function () { $("#onboarding-dialog").showModal(); }, 60);
    } else {
      applyPreferences();
      renderAll();
      const requestedView = location.hash.slice(1);
      if (["calendar", "workouts", "add", "progress", "profile"].includes(requestedView)) navigate(requestedView);
    }
  }

  function bindEvents() {
    $("#onboarding-form").addEventListener("submit", handleOnboarding);
    $("#workout-form").addEventListener("submit", saveWorkoutForm);
    $("#entry-form").addEventListener("submit", saveEntryForm);
    $("#template-search").addEventListener("input", renderTemplates);
    $("#exercise-search").addEventListener("input", renderExerciseLibrary);
    $("#progress-range").addEventListener("change", renderProgress);
    $("#theme-select").addEventListener("change", changeTheme);
    $("#import-input").addEventListener("change", importProfile);
    $("#export-button").addEventListener("click", exportProfile);
    $("#notification-button").addEventListener("click", requestNotifications);
    $("#privacy-button").addEventListener("click", function () { $("#privacy-dialog").showModal(); });
    $("#profile-button").addEventListener("click", function () { navigate("profile"); });
    $("#today-button").addEventListener("click", goToToday);
    $("#calendar-prev").addEventListener("click", function () { moveCalendar(-1); });
    $("#calendar-next").addEventListener("click", function () { moveCalendar(1); });
    $("#calendar-heading").addEventListener("click", openDatePicker);
    $("#hidden-date-picker").addEventListener("change", pickCalendarDate);
    $("#add-for-date").addEventListener("click", function () { openWorkoutDialog(null, selectedDate); });
    $("#new-template-button").addEventListener("click", function () { openTemplateDialog(); });
    $("#open-exercise-library").addEventListener("click", function () { openExerciseLibrary(); });
    $("#add-exercise-button").addEventListener("click", function () {
      openExerciseLibrary(function (exercise) {
        builderExercises.push(plannedExercise(exercise.id, exercise.name, 3, 8, 0));
        renderBuilderExercises();
      });
    });
    $("#new-custom-exercise").addEventListener("click", function () { openEntryDialog("custom"); });
    $("#delete-workout-button").addEventListener("click", deleteEditingWorkout);
    $("#duplicate-workout-button").addEventListener("click", duplicateEditingWorkout);
    $("#finish-workout-button").addEventListener("click", finishActiveWorkout);
    $("#finish-workout-bottom").addEventListener("click", finishActiveWorkout);
    $("#create-profile-button").addEventListener("click", function () { openEntryDialog("profile"); });
    $("#reject-adjustment").addEventListener("click", rejectAdjustment);
    $("#accept-adjustment").addEventListener("click", acceptAdjustment);
    $("#edit-adjustment").addEventListener("click", editAdjustment);

    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("input", handleDocumentInput);
  }

  function handleDocumentClick(event) {
    const nav = event.target.closest("[data-nav]");
    if (nav) return navigate(nav.dataset.nav);
    const mode = event.target.closest("[data-calendar-mode]");
    if (mode) {
      calendarMode = mode.dataset.calendarMode;
      $$("[data-calendar-mode]").forEach(function (button) { button.classList.toggle("selected", button === mode); });
      return renderCalendar();
    }
    const day = event.target.closest("[data-date]");
    if (day && (day.classList.contains("calendar-day") || day.classList.contains("week-day-button"))) {
      selectedDate = day.dataset.date;
      calendarDate = parseDateKey(selectedDate);
      renderCalendar();
      return;
    }
    const quick = event.target.closest("[data-quick-action]");
    if (quick) {
      const type = quick.dataset.quickAction;
      if (type === "workout") openWorkoutDialog(null, selectedDate);
      else openEntryDialog(type);
      return;
    }
    const close = event.target.closest("[data-close-dialog]");
    if (close) {
      const dialog = document.getElementById(close.dataset.closeDialog);
      if (dialog && dialog.open) dialog.close();
      return;
    }
    const agendaAction = event.target.closest("[data-agenda-action]");
    if (agendaAction) return handleAgendaAction(agendaAction.dataset.agendaAction, agendaAction.dataset.id);
    const templateAction = event.target.closest("[data-template-action]");
    if (templateAction) return handleTemplateAction(templateAction.dataset.templateAction, templateAction.dataset.id);
    const builderAction = event.target.closest("[data-builder-action]");
    if (builderAction) return handleBuilderAction(builderAction.dataset.builderAction, Number(builderAction.dataset.index));
    const exerciseAdd = event.target.closest("[data-exercise-id]");
    if (exerciseAdd) return chooseExercise(exerciseAdd.dataset.exerciseId);
    const filter = event.target.closest("[data-exercise-filter]");
    if (filter) { exerciseCategory = filter.dataset.exerciseFilter; return renderExerciseLibrary(); }
    const completeExercise = event.target.closest("[data-complete-exercise]");
    if (completeExercise) return toggleActiveExercise(Number(completeExercise.dataset.completeExercise));
    const profileAction = event.target.closest("[data-profile-action]");
    if (profileAction) return handleProfileAction(profileAction.dataset.profileAction, profileAction.dataset.id);
    const accent = event.target.closest("[data-accent]");
    if (accent) return changeAccent(accent.dataset.accent);
    const deleteGoal = event.target.closest("[data-delete-goal]");
    if (deleteGoal) return deleteItem("goals", deleteGoal.dataset.deleteGoal, "Delete this goal?");
    const editGoal = event.target.closest("[data-edit-goal]");
    if (editGoal) {
      const goal = activeProfile().goals.find(function (item) { return item.id === editGoal.dataset.editGoal; });
      if (goal) openEntryDialog("goal-edit", goal);
      return;
    }
    const deleteRecord = event.target.closest("[data-delete-record]");
    if (deleteRecord) return deleteItem("records", deleteRecord.dataset.deleteRecord, "Delete this personal record?");
  }

  function handleDocumentInput(event) {
    const builderField = event.target.closest("[data-builder-field]");
    if (builderField) {
      const item = builderExercises[Number(builderField.dataset.index)];
      if (!item) return;
      const field = builderField.dataset.builderField;
      item[field] = builderField.type === "number" ? number(builderField.value) : builderField.value;
    }
  }

  function handleOnboarding(event) {
    event.preventDefault();
    const name = $("#onboarding-name").value.trim();
    if (!name) return;
    const profile = makeProfile(name);
    state.profiles[profile.id] = profile;
    state.activeProfileId = profile.id;
    saveState();
    $("#onboarding-dialog").close();
    applyPreferences();
    renderAll();
    const requestedView = location.hash.slice(1);
    if (["calendar", "workouts", "add", "progress", "profile"].includes(requestedView)) navigate(requestedView);
    setTimeout(function () { $("#privacy-dialog").showModal(); }, 300);
  }

  function renderAll() {
    if (!activeProfile()) return;
    renderHeader();
    renderCalendar();
    renderTemplates();
    renderProgress();
    renderProfile();
    renderReminderBanner();
  }

  function renderHeader() {
    const profile = activeProfile();
    const label = new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
    $("#today-label").textContent = label;
    $("#avatar-initials").textContent = initials(profile.name);
    $("#large-avatar").textContent = initials(profile.name);
    $("#profile-title").textContent = profile.name;
  }

  function navigate(view) {
    activeView = view;
    if (history.replaceState) history.replaceState(null, "", "#" + view);
    $$(".view").forEach(function (section) { section.classList.toggle("active", section.dataset.view === view); });
    $$("[data-nav]").forEach(function (button) {
      const active = button.dataset.nav === view;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current");
    });
    const titles = { calendar: "Calendar", workouts: "Workouts", add: "Add", progress: "Progress", profile: "Profile" };
    $("#page-title").textContent = titles[view] || "Fitness Calendar";
    if (view === "calendar") renderCalendar();
    if (view === "workouts") renderTemplates();
    if (view === "progress") renderProgress();
    if (view === "profile") renderProfile();
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function goToToday() {
    calendarDate = startOfDay(new Date());
    selectedDate = formatDateKey(calendarDate);
    navigate("calendar");
  }

  function moveCalendar(direction) {
    if (calendarMode === "month") calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + direction, 1);
    else if (calendarMode === "week") calendarDate = addDays(calendarDate, direction * 7);
    else calendarDate = addDays(calendarDate, direction);
    selectedDate = formatDateKey(calendarDate);
    renderCalendar();
  }

  function openDatePicker() {
    const picker = $("#hidden-date-picker");
    picker.value = formatDateKey(calendarDate);
    if (picker.showPicker) picker.showPicker(); else picker.click();
  }

  function pickCalendarDate(event) {
    if (!event.target.value) return;
    calendarDate = parseDateKey(event.target.value);
    selectedDate = event.target.value;
    renderCalendar();
  }

  function updateConnectivity() {
    $("#offline-banner").hidden = navigator.onLine;
  }

  function showToast(message) {
    const region = $("#toast-region");
    region.innerHTML = '<div class="toast">' + escapeHTML(message) + "</div>";
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(function () { region.innerHTML = ""; }, 3200);
  }

  function renderCalendar() {
    const heading = $("#calendar-heading");
    if (calendarMode === "month") heading.textContent = calendarDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    else if (calendarMode === "week") {
      const start = startOfWeek(calendarDate);
      const end = addDays(start, 6);
      heading.textContent = start.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " – " + end.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    } else heading.textContent = calendarDate.toLocaleDateString(undefined, { weekday: "short", month: "long", day: "numeric", year: "numeric" });

    if (calendarMode === "month") renderMonth();
    else if (calendarMode === "week") renderWeek();
    else renderDay();
    renderAgenda();
  }

  function workoutsForDate(key) {
    const profile = activeProfile();
    return profile ? profile.workouts.filter(function (workout) { return workout.date === key; }).sort(function (a, b) { return (a.time || "99:99").localeCompare(b.time || "99:99"); }) : [];
  }

  function renderMonth() {
    const first = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1);
    const gridStart = addDays(first, -first.getDay());
    const todayKey = formatDateKey(new Date());
    const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    let html = '<div class="month-calendar"><div class="weekday-row">' + weekdayNames.map(function (name) { return "<span>" + name + "</span>"; }).join("") + '</div><div class="month-grid">';
    for (let index = 0; index < 42; index += 1) {
      const date = addDays(gridStart, index);
      const key = formatDateKey(date);
      const workouts = workoutsForDate(key);
      const classes = ["calendar-day"];
      if (date.getMonth() !== calendarDate.getMonth()) classes.push("outside");
      if (key === selectedDate) classes.push("selected");
      if (key === todayKey) classes.push("today");
      const dots = workouts.slice(0, 3).map(function (workout) { return '<i class="calendar-dot ' + escapeHTML(workout.status || "scheduled") + '"></i>'; }).join("");
      const labels = workouts.slice(0, 2).map(function (workout) { return '<span class="calendar-label">' + escapeHTML(workout.name) + "</span>"; }).join("");
      html += '<button type="button" class="' + classes.join(" ") + '" data-date="' + key + '" aria-label="' + escapeHTML(dateLabel(key)) + (workouts.length ? ", " + workouts.length + " workout" + (workouts.length === 1 ? "" : "s") : "") + '"><span class="day-number">' + date.getDate() + '</span><span class="calendar-dots">' + dots + "</span>" + labels + "</button>";
    }
    html += "</div></div>";
    $("#calendar-content").innerHTML = html;
  }

  function renderWeek() {
    const start = startOfWeek(calendarDate);
    const todayKey = formatDateKey(new Date());
    let strip = '<div class="week-strip">';
    for (let index = 0; index < 7; index += 1) {
      const date = addDays(start, index);
      const key = formatDateKey(date);
      strip += '<button type="button" class="week-day-button' + (key === selectedDate ? " selected" : "") + (key === todayKey ? " today" : "") + '" data-date="' + key + '"><span>' + date.toLocaleDateString(undefined, { weekday: "narrow" }) + "</span><strong>" + date.getDate() + "</strong></button>";
    }
    strip += "</div>";
    $("#calendar-content").innerHTML = strip + timelineHTML(selectedDate);
  }

  function renderDay() {
    selectedDate = formatDateKey(calendarDate);
    $("#calendar-content").innerHTML = timelineHTML(selectedDate);
  }

  function timelineHTML(key) {
    const workouts = workoutsForDate(key);
    const grouped = {};
    workouts.forEach(function (workout) { grouped[workout.time ? Number(workout.time.split(":")[0]) : 12] = (grouped[workout.time ? Number(workout.time.split(":")[0]) : 12] || []).concat(workout); });
    let html = '<div class="timeline">';
    for (let hour = 5; hour <= 22; hour += 1) {
      const label = new Date(2000, 0, 1, hour).toLocaleTimeString(undefined, { hour: "numeric" });
      html += '<div class="timeline-row"><span class="timeline-time">' + label + '</span><div class="timeline-slot">';
      (grouped[hour] || []).forEach(function (workout) {
        html += '<button type="button" class="timeline-event" data-agenda-action="open" data-id="' + workout.id + '">' + escapeHTML(workout.name) + " · " + escapeHTML(STATUS_LABELS[workout.status] || "Scheduled") + "</button>";
      });
      html += "</div></div>";
    }
    return html + "</div>";
  }

  function renderAgenda() {
    const workouts = workoutsForDate(selectedDate);
    const profile = activeProfile();
    const sleep = profile.sleep.find(function (entry) { return entry.date === selectedDate; });
    const food = profile.food.find(function (entry) { return entry.date === selectedDate; });
    $("#agenda-date").textContent = dateLabel(selectedDate, { weekday: "long", month: "long", day: "numeric" });
    let html = "";
    workouts.forEach(function (workout) {
      const exerciseCount = (workout.exercises || []).length;
      html += '<article class="agenda-item" data-status="' + escapeHTML(workout.status || "scheduled") + '"><i class="agenda-bar"></i><div class="agenda-main"><strong>' + escapeHTML(workout.name) + '</strong><span>' + escapeHTML(timeLabel(workout.time)) + " · " + exerciseCount + " exercise" + (exerciseCount === 1 ? "" : "s") + " · " + escapeHTML(STATUS_LABELS[workout.status] || "Scheduled") + '</span></div><div class="agenda-actions"><button class="mini-button" type="button" data-agenda-action="start" data-id="' + workout.id + '" aria-label="Start ' + escapeHTML(workout.name) + '">▶</button><button class="mini-button" type="button" data-agenda-action="open" data-id="' + workout.id + '" aria-label="Edit ' + escapeHTML(workout.name) + '">•••</button></div></article>';
    });
    if (sleep) html += '<article class="agenda-item"><i class="agenda-bar"></i><div class="agenda-main"><strong>Sleep check-in</strong><span>' + formatNumber(sleep.hours) + " hours · Quality " + escapeHTML(sleep.quality) + "/5</span></div></article>";
    if (food) html += '<article class="agenda-item"><i class="agenda-bar"></i><div class="agenda-main"><strong>Food check-in</strong><span>' + escapeHTML(food.amount || "Logged") + (food.protein ? " · " + formatNumber(food.protein) + "g protein" : "") + "</span></div></article>";
    if (!html) html = '<div class="empty-state"><strong>Nothing planned yet</strong><span>Add a workout or check-in for this day.</span></div>';
    $("#agenda-list").innerHTML = html;
  }

  function handleAgendaAction(action, id) {
    const workout = activeProfile().workouts.find(function (item) { return item.id === id; });
    if (!workout) return;
    if (action === "start") openActiveWorkout(workout);
    else openWorkoutDialog(workout);
  }

  function openWorkoutDialog(workout, date) {
    workoutDialogMode = "workout";
    $("#workout-dialog-title").textContent = workout ? "Edit workout" : "Add workout";
    $("#workout-id").value = workout ? workout.id : "";
    $("#workout-name").value = workout ? workout.name : "";
    $("#workout-date").value = workout ? workout.date : (date || selectedDate || formatDateKey(new Date()));
    $("#workout-time").value = workout ? workout.time || "" : "";
    $("#workout-category").value = workout ? workout.category || "Strength" : "Strength";
    $("#workout-status").value = workout ? workout.status || "scheduled" : "scheduled";
    $("#workout-notes").value = workout ? workout.notes || "" : "";
    populateGoalSelect(workout ? workout.goalId : "");
    builderExercises = clone(workout ? workout.exercises || [] : []);
    $("#delete-workout-button").hidden = !workout;
    $("#duplicate-workout-button").hidden = !workout;
    renderBuilderExercises();
    $("#workout-dialog").showModal();
    setTimeout(function () { $("#workout-name").focus(); }, 80);
  }

  function openTemplateDialog(template) {
    workoutDialogMode = "template";
    $("#workout-dialog-title").textContent = template ? "Edit template" : "New template";
    $("#workout-id").value = template ? template.id : "";
    $("#workout-name").value = template ? template.name : "";
    $("#workout-date").value = selectedDate;
    $("#workout-time").value = "";
    $("#workout-category").value = template ? template.category || "Strength" : "Strength";
    $("#workout-status").value = "scheduled";
    $("#workout-notes").value = template ? template.notes || "" : "";
    populateGoalSelect("");
    builderExercises = clone(template ? template.exercises || [] : []);
    $("#delete-workout-button").hidden = !template;
    $("#duplicate-workout-button").hidden = true;
    renderBuilderExercises();
    $("#workout-dialog").showModal();
  }

  function populateGoalSelect(selected) {
    const select = $("#workout-goal");
    select.innerHTML = '<option value="">No linked goal</option>' + activeProfile().goals.map(function (goal) { return '<option value="' + goal.id + '">' + escapeHTML(goal.name) + "</option>"; }).join("");
    select.value = selected || "";
  }

  function renderBuilderExercises() {
    const list = $("#workout-exercise-list");
    if (!builderExercises.length) {
      list.innerHTML = '<div class="empty-state"><strong>No exercises yet</strong><span>Add movements from the exercise library.</span></div>';
      return;
    }
    list.innerHTML = builderExercises.map(function (exercise, index) {
      return '<article class="builder-exercise"><div class="builder-exercise-header"><strong>' + escapeHTML(exercise.name) + '</strong><button class="drag-handle" type="button" data-builder-action="move" data-index="' + index + '" aria-label="Move ' + escapeHTML(exercise.name) + ' down">↕</button><button class="remove-button" type="button" data-builder-action="remove" data-index="' + index + '" aria-label="Remove ' + escapeHTML(exercise.name) + '">×</button></div><div class="builder-fields"><label>Sets<input type="number" inputmode="numeric" min="1" max="30" value="' + number(exercise.sets, 1) + '" data-builder-field="sets" data-index="' + index + '"></label><label>Reps<input type="number" inputmode="numeric" min="0" max="999" value="' + number(exercise.reps) + '" data-builder-field="reps" data-index="' + index + '"></label><label>Weight<input type="number" inputmode="decimal" min="0" step="0.5" value="' + number(exercise.weight) + '" data-builder-field="weight" data-index="' + index + '"></label><label>Minutes<input type="number" inputmode="numeric" min="0" value="' + number(exercise.duration) + '" data-builder-field="duration" data-index="' + index + '"></label><label>Distance<input type="number" inputmode="decimal" min="0" step="0.1" value="' + number(exercise.distance) + '" data-builder-field="distance" data-index="' + index + '"></label><label>Rest sec<input type="number" inputmode="numeric" min="0" step="5" value="' + number(exercise.rest, 90) + '" data-builder-field="rest" data-index="' + index + '"></label></div><label>Notes<input type="text" value="' + escapeHTML(exercise.notes || "") + '" data-builder-field="notes" data-index="' + index + '" placeholder="Optional cues"></label></article>';
    }).join("");
  }

  function handleBuilderAction(action, index) {
    if (action === "remove") builderExercises.splice(index, 1);
    if (action === "move" && builderExercises.length > 1) {
      const target = index === builderExercises.length - 1 ? 0 : index + 1;
      const item = builderExercises.splice(index, 1)[0];
      builderExercises.splice(target, 0, item);
    }
    renderBuilderExercises();
  }

  function saveWorkoutForm(event) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    if (!builderExercises.length) {
      showToast("Add at least one exercise before saving.");
      return;
    }
    const profile = activeProfile();
    const id = $("#workout-id").value || uid(workoutDialogMode === "template" ? "template" : "workout");
    const base = {
      id: id,
      name: $("#workout-name").value.trim(),
      category: $("#workout-category").value,
      notes: $("#workout-notes").value.trim(),
      exercises: clone(builderExercises)
    };
    if (workoutDialogMode === "template") {
      const index = profile.templates.findIndex(function (item) { return item.id === id; });
      if (index >= 0) profile.templates[index] = base; else profile.templates.push(base);
      showToast("Template saved.");
    } else {
      const workout = Object.assign(base, {
        date: $("#workout-date").value,
        time: $("#workout-time").value,
        goalId: $("#workout-goal").value,
        status: $("#workout-status").value,
        completedAt: null,
        sessionNotes: ""
      });
      const index = profile.workouts.findIndex(function (item) { return item.id === id; });
      if (index >= 0) {
        workout.status = $("#workout-status").value || profile.workouts[index].status || "scheduled";
        workout.completedAt = profile.workouts[index].completedAt || null;
        workout.sessionNotes = profile.workouts[index].sessionNotes || "";
        profile.workouts[index] = workout;
      } else profile.workouts.push(workout);
      selectedDate = workout.date;
      calendarDate = parseDateKey(workout.date);
      showToast("Workout saved.");
    }
    saveState();
    $("#workout-dialog").close();
    renderAll();
  }

  function deleteEditingWorkout() {
    const id = $("#workout-id").value;
    if (!id) return;
    confirmAction("Delete this " + (workoutDialogMode === "template" ? "template" : "workout") + "?", "This cannot be undone.", function () {
      const collection = workoutDialogMode === "template" ? "templates" : "workouts";
      activeProfile()[collection] = activeProfile()[collection].filter(function (item) { return item.id !== id; });
      saveState();
      $("#workout-dialog").close();
      renderAll();
      showToast("Deleted.");
    });
  }

  function duplicateEditingWorkout() {
    if (workoutDialogMode !== "workout") return;
    const id = $("#workout-id").value;
    const source = activeProfile().workouts.find(function (item) { return item.id === id; });
    if (!source) return;
    const copy = clone(source);
    copy.id = "";
    copy.name += " copy";
    copy.date = addDaysKey(source.date, 7);
    copy.status = "scheduled";
    copy.completedAt = null;
    copy.exercises.forEach(function (exercise) { exercise.id = uid("plan"); exercise.actualSets = []; exercise.actualNotes = ""; });
    $("#workout-dialog").close();
    openWorkoutDialog(copy, copy.date);
    showToast("Copy ready to schedule.");
  }

  function confirmAction(title, message, callback) {
    $("#confirm-title").textContent = title;
    $("#confirm-message").textContent = message;
    confirmCallback = callback;
    const dialog = $("#confirm-dialog");
    dialog.showModal();
    dialog.addEventListener("close", function onClose() {
      dialog.removeEventListener("close", onClose);
      if (dialog.returnValue === "default" && confirmCallback) confirmCallback();
      confirmCallback = null;
    });
  }

  function renderTemplates() {
    const profile = activeProfile();
    if (!profile) return;
    const query = $("#template-search").value.trim().toLowerCase();
    const templates = profile.templates.filter(function (template) { return !query || (template.name + " " + template.category).toLowerCase().includes(query); });
    $("#template-list").innerHTML = templates.length ? templates.map(function (template) {
      const totalSets = (template.exercises || []).reduce(function (sum, exercise) { return sum + number(exercise.sets); }, 0);
      return '<article class="template-card"><div class="template-card-header"><div><span class="category-pill">' + escapeHTML(template.category) + '</span><h3>' + escapeHTML(template.name) + '</h3></div><button class="mini-button" type="button" data-template-action="edit" data-id="' + template.id + '" aria-label="Edit ' + escapeHTML(template.name) + '">•••</button></div><div class="template-meta"><span>' + template.exercises.length + ' exercises</span><span>' + totalSets + ' planned sets</span></div><p class="muted">' + escapeHTML(template.notes || "Ready when you are.") + '</p><div class="template-actions"><button class="primary-button compact" type="button" data-template-action="schedule" data-id="' + template.id + '">Schedule</button><button class="secondary-button compact" type="button" data-template-action="duplicate" data-id="' + template.id + '" aria-label="Duplicate ' + escapeHTML(template.name) + '">⧉</button><button class="secondary-button compact" type="button" data-template-action="start" data-id="' + template.id + '" aria-label="Start ' + escapeHTML(template.name) + '">▶</button></div></article>';
    }).join("") : '<div class="empty-state"><strong>No matching templates</strong><span>Try another search or create a template.</span></div>';
  }

  function handleTemplateAction(action, id) {
    const profile = activeProfile();
    const template = profile.templates.find(function (item) { return item.id === id; });
    if (!template) return;
    if (action === "edit") return openTemplateDialog(template);
    if (action === "duplicate") {
      const copy = clone(template);
      copy.id = uid("template");
      copy.name += " copy";
      copy.exercises.forEach(function (exercise) { exercise.id = uid("plan"); });
      profile.templates.push(copy);
      saveState();
      renderTemplates();
      return showToast("Template duplicated.");
    }
    if (action === "schedule") return openWorkoutDialog({
      id: "", name: template.name, category: template.category, notes: template.notes,
      date: selectedDate, time: "", goalId: "", status: "scheduled", exercises: clone(template.exercises)
    }, selectedDate);
    if (action === "start") {
      const workout = {
        id: uid("workout"), name: template.name, category: template.category, notes: template.notes,
        date: formatDateKey(new Date()), time: new Date().toTimeString().slice(0, 5), goalId: "", status: "scheduled",
        completedAt: null, sessionNotes: "", exercises: clone(template.exercises)
      };
      workout.exercises.forEach(function (exercise) { exercise.id = uid("plan"); });
      profile.workouts.push(workout);
      saveState();
      openActiveWorkout(workout);
    }
  }

  function openExerciseLibrary(callback) {
    exerciseSelectionCallback = callback || null;
    exerciseCategory = "All";
    $("#exercise-search").value = "";
    renderExerciseLibrary();
    $("#exercise-dialog").showModal();
  }

  function renderExerciseLibrary() {
    const query = $("#exercise-search").value.trim().toLowerCase();
    const exercises = allExercises();
    const categories = ["All"].concat(Array.from(new Set(exercises.map(function (exercise) { return exercise.category; }))).sort());
    $("#exercise-filters").innerHTML = categories.map(function (category) {
      return '<button type="button" class="filter-chip' + (category === exerciseCategory ? " selected" : "") + '" data-exercise-filter="' + escapeHTML(category) + '">' + escapeHTML(category) + "</button>";
    }).join("");
    const filtered = exercises.filter(function (exercise) {
      const categoryMatch = exerciseCategory === "All" || exercise.category === exerciseCategory;
      const text = [exercise.name, exercise.category, exercise.primaryMuscle, exercise.equipment].join(" ").toLowerCase();
      return categoryMatch && (!query || text.includes(query));
    }).slice(0, 120);
    $("#exercise-results").innerHTML = filtered.length ? filtered.map(function (exercise) {
      return '<article class="exercise-row"><span class="exercise-glyph">' + escapeHTML(exercise.name.charAt(0)) + '</span><div class="exercise-info"><strong>' + escapeHTML(exercise.name) + '</strong><span>' + escapeHTML(exercise.primaryMuscle) + " · " + escapeHTML(exercise.equipment) + (exercise.custom ? " · Custom" : "") + '</span></div><button class="secondary-button compact" type="button" data-exercise-id="' + exercise.id + '">' + (exerciseSelectionCallback ? "Add" : "View") + "</button></article>";
    }).join("") : '<div class="empty-state"><strong>No exercises found</strong><span>Try a different search or add a custom exercise.</span></div>';
  }

  function chooseExercise(id) {
    const exercise = findExercise(id);
    if (!exercise) return;
    if (exerciseSelectionCallback) {
      exerciseSelectionCallback(exercise);
      $("#exercise-dialog").close();
      exerciseSelectionCallback = null;
      showToast(exercise.name + " added.");
    } else if (exercise.custom) {
      openEntryDialog("custom-edit", exercise);
    } else {
      showToast(exercise.instructions || exercise.name);
    }
  }

  function openActiveWorkout(workout) {
    activeWorkoutId = workout.id;
    workout.exercises = (workout.exercises || []).map(function (exercise) {
      const copy = exercise;
      if (!Array.isArray(copy.actualSets) || !copy.actualSets.length) {
        copy.actualSets = Array.from({ length: Math.max(1, number(copy.sets, 1)) }, function () {
          return { reps: number(copy.reps), weight: number(copy.weight), duration: number(copy.duration), distance: number(copy.distance), effort: number(copy.effort, 7), complete: false };
        });
      }
      return copy;
    });
    $("#active-workout-title").textContent = workout.name;
    $("#active-workout-date").textContent = dateLabel(workout.date, { weekday: "short", month: "short", day: "numeric" });
    $("#session-notes").value = workout.sessionNotes || "";
    renderActiveWorkout();
    $("#active-workout-dialog").showModal();
  }

  function renderActiveWorkout() {
    const workout = activeProfile().workouts.find(function (item) { return item.id === activeWorkoutId; });
    if (!workout) return;
    const totalSets = workout.exercises.reduce(function (sum, exercise) { return sum + exercise.actualSets.length; }, 0);
    const completedSets = workout.exercises.reduce(function (sum, exercise) { return sum + exercise.actualSets.filter(function (set) { return set.complete; }).length; }, 0);
    const volume = workout.exercises.reduce(function (sum, exercise) { return sum + exercise.actualSets.reduce(function (subtotal, set) { return subtotal + number(set.weight) * number(set.reps); }, 0); }, 0);
    $("#active-workout-summary").innerHTML = '<div class="summary-cell"><strong>' + completedSets + "/" + totalSets + '</strong><span>sets done</span></div><div class="summary-cell"><strong>' + workout.exercises.length + '</strong><span>exercises</span></div><div class="summary-cell"><strong>' + formatNumber(volume) + '</strong><span>volume</span></div>';
    $("#active-exercise-list").innerHTML = workout.exercises.map(function (exercise, exerciseIndex) {
      const isComplete = exercise.actualSets.length > 0 && exercise.actualSets.every(function (set) { return set.complete; });
      const previous = previousResult(exercise.exerciseId, workout.id);
      const rows = exercise.actualSets.map(function (set, setIndex) {
        return '<tr><td>' + (setIndex + 1) + '</td><td><input type="number" inputmode="decimal" min="0" step="0.5" value="' + number(set.weight) + '" data-active-field="weight" data-exercise-index="' + exerciseIndex + '" data-set-index="' + setIndex + '" aria-label="Set ' + (setIndex + 1) + ' weight"></td><td><input type="number" inputmode="numeric" min="0" value="' + number(set.reps) + '" data-active-field="reps" data-exercise-index="' + exerciseIndex + '" data-set-index="' + setIndex + '" aria-label="Set ' + (setIndex + 1) + ' repetitions"></td><td><input class="set-check" type="checkbox" ' + (set.complete ? "checked" : "") + ' data-active-field="complete" data-exercise-index="' + exerciseIndex + '" data-set-index="' + setIndex + '" aria-label="Mark set ' + (setIndex + 1) + ' complete"></td></tr>';
      }).join("");
      const details = '<details class="result-details"><summary>Duration, distance & effort</summary><div class="result-detail-grid"><label>Minutes<input type="number" inputmode="decimal" min="0" step="0.1" value="' + number(exercise.actualDuration || exercise.duration) + '" data-active-exercise-field="actualDuration" data-exercise-index="' + exerciseIndex + '"></label><label>Distance<input type="number" inputmode="decimal" min="0" step="0.01" value="' + number(exercise.actualDistance || exercise.distance) + '" data-active-exercise-field="actualDistance" data-exercise-index="' + exerciseIndex + '"></label><label>Effort 1–10<input type="number" inputmode="numeric" min="1" max="10" value="' + number(exercise.actualEffort || exercise.effort, 7) + '" data-active-exercise-field="actualEffort" data-exercise-index="' + exerciseIndex + '"></label><label>Failure point<input type="text" value="' + escapeHTML(exercise.failurePoint || "") + '" data-active-exercise-field="failurePoint" data-exercise-index="' + exerciseIndex + '" placeholder="e.g., set 4, rep 3"></label></div></details>';
      return '<article class="active-card' + (isComplete ? " complete" : "") + '"><div class="active-card-header"><div><strong>' + escapeHTML(exercise.name) + '</strong><p>Planned: ' + number(exercise.sets, 1) + " × " + number(exercise.reps) + (number(exercise.weight) ? " at " + formatNumber(exercise.weight) : "") + '</p></div><button class="completion-button" type="button" data-complete-exercise="' + exerciseIndex + '" aria-label="Mark ' + escapeHTML(exercise.name) + ' complete">' + (isComplete ? "✓" : "○") + '</button></div>' + (previous ? '<div class="previous-result">Previous: ' + escapeHTML(previous) + "</div>" : "") + '<table class="set-table"><thead><tr><th>Set</th><th>Weight</th><th>Reps</th><th>Done</th></tr></thead><tbody>' + rows + "</tbody></table>" + details + '<label class="active-card-notes">Exercise notes<textarea rows="1" data-active-note="' + exerciseIndex + '" placeholder="Effort, failure point, or cue">' + escapeHTML(exercise.actualNotes || "") + "</textarea></label></article>";
    }).join("");
    $$('[data-active-field]').forEach(function (input) { input.addEventListener("change", updateActiveSet); });
    $$('[data-active-exercise-field]').forEach(function (input) { input.addEventListener("change", updateActiveExerciseField); });
    $$('[data-active-note]').forEach(function (input) { input.addEventListener("input", updateActiveNote); });
  }

  function previousResult(exerciseId, excludeWorkoutId) {
    const matches = activeProfile().workouts.filter(function (workout) {
      return workout.id !== excludeWorkoutId && (workout.status === "completed" || workout.status === "partial") && workout.exercises.some(function (exercise) { return exercise.exerciseId === exerciseId; });
    }).sort(function (a, b) { return b.date.localeCompare(a.date); });
    if (!matches.length) return "No prior result";
    const exercise = matches[0].exercises.find(function (item) { return item.exerciseId === exerciseId; });
    const completed = (exercise.actualSets || []).filter(function (set) { return set.complete; });
    if (!completed.length) return "No completed sets";
    const best = completed.reduce(function (result, set) { return number(set.weight) * number(set.reps) > number(result.weight) * number(result.reps) ? set : result; }, completed[0]);
    return completed.length + " sets; best " + formatNumber(best.weight) + " × " + formatNumber(best.reps);
  }

  function updateActiveSet(event) {
    const workout = activeProfile().workouts.find(function (item) { return item.id === activeWorkoutId; });
    const input = event.target;
    const set = workout.exercises[Number(input.dataset.exerciseIndex)].actualSets[Number(input.dataset.setIndex)];
    set[input.dataset.activeField] = input.type === "checkbox" ? input.checked : number(input.value);
    saveState();
    renderActiveWorkout();
  }

  function updateActiveNote(event) {
    const workout = activeProfile().workouts.find(function (item) { return item.id === activeWorkoutId; });
    workout.exercises[Number(event.target.dataset.activeNote)].actualNotes = event.target.value;
    saveState();
  }

  function updateActiveExerciseField(event) {
    const workout = activeProfile().workouts.find(function (item) { return item.id === activeWorkoutId; });
    const exercise = workout.exercises[Number(event.target.dataset.exerciseIndex)];
    const fieldName = event.target.dataset.activeExerciseField;
    exercise[fieldName] = event.target.type === "number" ? number(event.target.value) : event.target.value;
    saveState();
  }

  function toggleActiveExercise(index) {
    const workout = activeProfile().workouts.find(function (item) { return item.id === activeWorkoutId; });
    const exercise = workout.exercises[index];
    const makeComplete = !exercise.actualSets.every(function (set) { return set.complete; });
    exercise.actualSets.forEach(function (set) { set.complete = makeComplete; });
    saveState();
    renderActiveWorkout();
  }

  function finishActiveWorkout() {
    const workout = activeProfile().workouts.find(function (item) { return item.id === activeWorkoutId; });
    if (!workout) return;
    workout.sessionNotes = $("#session-notes").value.trim();
    const allSets = workout.exercises.flatMap(function (exercise) { return exercise.actualSets || []; });
    const done = allSets.filter(function (set) { return set.complete; }).length;
    workout.status = done === allSets.length && done > 0 ? "completed" : done > 0 ? "partial" : "missed";
    workout.completedAt = new Date().toISOString();
    updateRecordsFromWorkout(workout);
    updateLinkedGoal(workout);
    saveState();
    $("#active-workout-dialog").close();
    showToast(workout.status === "completed" ? "Workout complete. Nice work." : workout.status === "partial" ? "Partial workout saved. Your next plan can be adjusted." : "Workout saved as incomplete.");
    renderAll();
    if (workout.status === "partial" || workout.status === "missed") setTimeout(function () { suggestAdjustment(workout); }, 350);
  }

  function suggestAdjustment(workout) {
    const incomplete = workout.exercises.find(function (exercise) { return !(exercise.actualSets || []).every(function (set) { return set.complete; }); }) || workout.exercises[0];
    if (!incomplete) return;
    const reducedWeight = number(incomplete.weight) > 0 ? Math.max(0, Math.round(number(incomplete.weight) * .95 / 2.5) * 2.5) : 0;
    const reducedReps = Math.max(1, number(incomplete.reps, 1) - 1);
    const future = activeProfile().workouts.filter(function (item) { return item.date > workout.date && item.exercises.some(function (exercise) { return exercise.exerciseId === incomplete.exerciseId; }); }).sort(function (a, b) { return a.date.localeCompare(b.date); })[0];
    pendingAdjustment = {
      sourceWorkoutId: workout.id,
      exerciseId: incomplete.exerciseId,
      exerciseName: incomplete.name,
      weight: reducedWeight,
      reps: reducedReps,
      targetWorkoutId: future ? future.id : null
    };
    $("#adjustment-message").textContent = reducedWeight > 0
      ? "Try " + reducedWeight + " lb for " + incomplete.name + " next time (about 5% lighter), or edit the suggestion first."
      : "Try " + reducedReps + " repetition" + (reducedReps === 1 ? "" : "s") + " per set for " + incomplete.name + " next time, or edit the plan first.";
    $("#adjustment-dialog").showModal();
  }

  function adjustmentTarget() {
    if (!pendingAdjustment) return null;
    const profile = activeProfile();
    if (pendingAdjustment.targetWorkoutId) return profile.workouts.find(function (item) { return item.id === pendingAdjustment.targetWorkoutId; });
    const source = profile.workouts.find(function (item) { return item.id === pendingAdjustment.sourceWorkoutId; });
    if (!source) return null;
    const copy = clone(source);
    copy.id = uid("workout");
    copy.name = source.name + " · adjusted";
    copy.date = addDaysKey(source.date, 7);
    copy.status = "scheduled";
    copy.completedAt = null;
    copy.sessionNotes = "";
    copy.exercises.forEach(function (exercise) { exercise.id = uid("plan"); exercise.actualSets = []; exercise.actualNotes = ""; });
    profile.workouts.push(copy);
    pendingAdjustment.targetWorkoutId = copy.id;
    return copy;
  }

  function acceptAdjustment() {
    const target = adjustmentTarget();
    if (!target || !pendingAdjustment) return rejectAdjustment();
    const exercise = target.exercises.find(function (item) { return item.exerciseId === pendingAdjustment.exerciseId; });
    if (exercise) {
      if (pendingAdjustment.weight > 0) exercise.weight = pendingAdjustment.weight;
      else exercise.reps = pendingAdjustment.reps;
      exercise.notes = (exercise.notes ? exercise.notes + " · " : "") + "Locally suggested adjustment after an incomplete session.";
    }
    saveState();
    $("#adjustment-dialog").close();
    pendingAdjustment = null;
    renderAll();
    showToast("The next workout was adjusted.");
  }

  function rejectAdjustment() {
    if ($("#adjustment-dialog").open) $("#adjustment-dialog").close();
    pendingAdjustment = null;
    showToast("Original plan kept.");
  }

  function editAdjustment() {
    const target = adjustmentTarget();
    if (!target) return rejectAdjustment();
    saveState();
    $("#adjustment-dialog").close();
    pendingAdjustment = null;
    openWorkoutDialog(target);
  }

  function updateRecordsFromWorkout(workout) {
    workout.exercises.forEach(function (exercise) {
      const completed = (exercise.actualSets || []).filter(function (set) { return set.complete; });
      if (!completed.length) return;
      const bestWeight = Math.max.apply(null, completed.map(function (set) { return number(set.weight); }));
      const bestReps = Math.max.apply(null, completed.map(function (set) { return number(set.reps); }));
      const existing = activeProfile().records.find(function (record) { return record.exerciseId === exercise.exerciseId && record.type === "Highest weight"; });
      if (bestWeight > 0 && (!existing || bestWeight > number(existing.value))) {
        if (existing) { existing.value = bestWeight; existing.date = workout.date; }
        else activeProfile().records.push({ id: uid("record"), name: exercise.name, exerciseId: exercise.exerciseId, type: "Highest weight", value: bestWeight, unit: "lb", date: workout.date, automatic: true });
      }
      const repRecord = activeProfile().records.find(function (record) { return record.exerciseId === exercise.exerciseId && record.type === "Most repetitions"; });
      if (bestReps > 0 && (!repRecord || bestReps > number(repRecord.value))) {
        if (repRecord) { repRecord.value = bestReps; repRecord.date = workout.date; }
        else activeProfile().records.push({ id: uid("record"), name: exercise.name, exerciseId: exercise.exerciseId, type: "Most repetitions", value: bestReps, unit: "reps", date: workout.date, automatic: true });
      }
    });
  }

  function updateLinkedGoal(workout) {
    if (!workout.goalId || workout.status !== "completed") return;
    const goal = activeProfile().goals.find(function (item) { return item.id === workout.goalId; });
    if (goal && /workout/i.test(goal.unit)) goal.currentValue = number(goal.currentValue) + 1;
  }

  function openEntryDialog(type, existing) {
    const config = entryConfig(type, existing || {});
    if (!config) return;
    $("#entry-type").value = type;
    $("#entry-eyebrow").textContent = config.eyebrow;
    $("#entry-dialog-title").textContent = config.title;
    $("#entry-fields").innerHTML = config.fields;
    if (type === "custom-edit") {
      $("#entry-measurement").value = existing.measurement || "weight_reps";
      $("#delete-custom-exercise").addEventListener("click", function () {
        confirmAction("Delete this custom exercise?", "Existing workout history will keep its recorded name, but the exercise will leave your library.", function () {
          activeProfile().customExercises = activeProfile().customExercises.filter(function (exercise) { return exercise.id !== existing.id; });
          saveState();
          $("#entry-dialog").close();
          renderExerciseLibrary();
          showToast("Custom exercise deleted.");
        });
      });
    }
    $("#entry-dialog").showModal();
    const firstInput = $("#entry-fields input, #entry-fields select, #entry-fields textarea");
    if (firstInput) setTimeout(function () { firstInput.focus(); }, 80);
  }

  function field(label, id, type, value, attributes, span) {
    return '<label' + (span ? ' class="span-2"' : "") + '>' + escapeHTML(label) + '<input id="entry-' + id + '" type="' + type + '" value="' + escapeHTML(value == null ? "" : value) + '" ' + (attributes || "") + "></label>";
  }

  function entryConfig(type, data) {
    const today = selectedDate || formatDateKey(new Date());
    if (type === "sleep") return {
      eyebrow: "Daily recovery", title: "Record sleep",
      fields: field("Date", "date", "date", data.date || today, "required") + field("Hours slept", "hours", "number", data.hours || "", 'inputmode="decimal" min="0" max="24" step="0.25" required') +
        '<label>Sleep quality<select id="entry-quality"><option value="1">1 · Poor</option><option value="2">2</option><option value="3" selected>3 · Okay</option><option value="4">4</option><option value="5">5 · Excellent</option></select></label>' +
        '<label>Energy level<select id="entry-energy"><option value="1">1 · Very low</option><option value="2">2</option><option value="3" selected>3</option><option value="4">4</option><option value="5">5 · High</option></select></label>' +
        '<label>Soreness<select id="entry-soreness"><option value="1">1 · None</option><option value="2">2</option><option value="3" selected>3</option><option value="4">4</option><option value="5">5 · Very sore</option></select></label>' +
        '<label>Recovery<select id="entry-recovery"><option value="1">1 · Poor</option><option value="2">2</option><option value="3" selected>3</option><option value="4">4</option><option value="5">5 · Ready</option></select></label>' +
        '<label class="span-2">Notes<textarea id="entry-notes" rows="3" placeholder="Optional recovery notes"></textarea></label>'
    };
    if (type === "food") return {
      eyebrow: "Daily nutrition", title: "Record food",
      fields: field("Date", "date", "date", data.date || today, "required") +
        '<label>Amount eaten<select id="entry-amount"><option>Much less than normal</option><option>Less than normal</option><option selected>Normal amount</option><option>More than normal</option><option>Much more than normal</option></select></label>' +
        field("Calories (optional)", "calories", "number", "", 'inputmode="numeric" min="0"') + field("Protein, g", "protein", "number", "", 'inputmode="decimal" min="0" step="0.1"') +
        field("Carbohydrates, g", "carbs", "number", "", 'inputmode="decimal" min="0" step="0.1"') + field("Fat, g", "fat", "number", "", 'inputmode="decimal" min="0" step="0.1"') +
        field("Water, oz", "water", "number", "", 'inputmode="decimal" min="0" step="0.1"') + '<label>Meals<input id="entry-meals" type="text" placeholder="Optional meal summary"></label>' +
        '<label class="span-2">Notes<textarea id="entry-notes" rows="3" placeholder="Optional nutrition notes"></textarea></label>'
    };
    if (type === "goal") return {
      eyebrow: "A clear next target", title: "Create goal",
      fields: field("Goal name", "name", "text", "", 'maxlength="80" required', true) +
        '<label>Category<select id="entry-category"><option>Strength</option><option>Consistency</option><option>Cardio</option><option>Mobility</option><option>Body weight</option><option>Sleep</option><option>Nutrition</option><option>Other</option></select></label>' +
        field("Unit", "unit", "text", "lb", 'maxlength="24" placeholder="lb, reps, minutes" required') + field("Starting value", "start", "number", "0", 'inputmode="decimal" step="0.1" required') +
        field("Target value", "target", "number", "", 'inputmode="decimal" step="0.1" required') + field("Current value", "current", "number", "0", 'inputmode="decimal" step="0.1" required') +
        field("Start date", "start-date", "date", today, "required") + field("Target date", "target-date", "date", addDaysKey(today, 90), "required") +
        '<label class="span-2">Notes<textarea id="entry-notes" rows="3"></textarea></label>'
    };
    if (type === "goal-edit") return {
      eyebrow: "Update your target", title: "Edit goal",
      fields: '<input id="entry-id" type="hidden" value="' + escapeHTML(data.id) + '">' + field("Goal name", "name", "text", data.name, 'maxlength="80" required', true) +
        field("Category", "category", "text", data.category, 'maxlength="30" required') + field("Unit", "unit", "text", data.unit, 'maxlength="24" required') +
        field("Starting value", "start", "number", data.startValue, 'inputmode="decimal" step="0.1" required') + field("Target value", "target", "number", data.targetValue, 'inputmode="decimal" step="0.1" required') +
        field("Current value", "current", "number", data.currentValue, 'inputmode="decimal" step="0.1" required') + field("Start date", "start-date", "date", data.startDate, "required") +
        field("Target date", "target-date", "date", data.targetDate, "required") + '<label class="span-2">Notes<textarea id="entry-notes" rows="3">' + escapeHTML(data.notes || "") + "</textarea></label>"
    };
    if (type === "reminder") return {
      eyebrow: "Keep it visible", title: "Create reminder",
      fields: field("Reminder", "name", "text", "", 'maxlength="100" required', true) +
        '<label>Type<select id="entry-category"><option>Workout</option><option>Sleep</option><option>Food</option><option>Goal</option><option>Recovery</option><option>Missed workout</option></select></label>' +
        field("Date", "date", "date", today, "required") + field("Time", "time", "time", "18:00", "") +
        '<label class="span-2">Notes<textarea id="entry-notes" rows="3"></textarea></label>'
    };
    if (type === "record") return {
      eyebrow: "Save a milestone", title: "Add personal record",
      fields: field("Exercise or record name", "name", "text", "", 'maxlength="80" required', true) +
        '<label>Record type<select id="entry-category"><option>Highest weight</option><option>Most repetitions</option><option>Fastest time</option><option>Longest duration</option><option>Longest distance</option><option>Highest volume</option><option>Other</option></select></label>' +
        field("Value", "value", "number", "", 'inputmode="decimal" step="0.01" required') + field("Unit", "unit", "text", "lb", 'maxlength="20" required') + field("Date", "date", "date", today, "required") +
        '<label class="span-2">Notes<textarea id="entry-notes" rows="3"></textarea></label>'
    };
    if (type === "profile") return {
      eyebrow: "Separate local data", title: "Create profile",
      fields: field("Profile name", "name", "text", "", 'autocomplete="name" maxlength="40" required', true) + '<div class="privacy-callout span-2"><strong>Local profile only</strong><span>This profile will exist only in this browser. It is not an online account.</span></div>'
    };
    if (type === "rename-profile") return {
      eyebrow: "Update local profile", title: "Rename profile",
      fields: '<input id="entry-id" type="hidden" value="' + escapeHTML(data.id) + '">' + field("Profile name", "name", "text", data.name, 'autocomplete="name" maxlength="40" required', true)
    };
    if (type === "custom") return {
      eyebrow: "Your exercise library", title: "Add custom exercise",
      fields: field("Exercise name", "name", "text", "", 'maxlength="80" required', true) +
        '<label>Category<select id="entry-category"><option>Strength</option><option>Weightlifting</option><option>Bodybuilding</option><option>Cardio</option><option>Mobility</option><option>Flexibility</option><option>Bodyweight</option><option>Rehabilitation</option><option>Other</option></select></label>' +
        field("Primary muscle", "muscle", "text", "", 'maxlength="40" required') + field("Equipment", "equipment", "text", "", 'maxlength="40" required') +
        '<label>Measurement<select id="entry-measurement"><option value="weight_reps">Weight & reps</option><option value="reps">Repetitions</option><option value="duration">Duration</option><option value="distance">Distance</option><option value="distance_time">Distance & time</option></select></label>' +
        '<label class="span-2">Instructions<textarea id="entry-notes" rows="3"></textarea></label>'
    };
    if (type === "custom-edit") return {
      eyebrow: "Your exercise library", title: "Edit custom exercise",
      fields: '<input id="entry-id" type="hidden" value="' + escapeHTML(data.id) + '">' + field("Exercise name", "name", "text", data.name, 'maxlength="80" required', true) +
        '<label>Category<input id="entry-category" type="text" value="' + escapeHTML(data.category) + '" maxlength="40" required></label>' +
        field("Primary muscle", "muscle", "text", data.primaryMuscle, 'maxlength="40" required') + field("Equipment", "equipment", "text", data.equipment, 'maxlength="40" required') +
        '<label>Measurement<select id="entry-measurement"><option value="weight_reps">Weight & reps</option><option value="reps">Repetitions</option><option value="duration">Duration</option><option value="distance">Distance</option><option value="distance_time">Distance & time</option></select></label>' +
        '<label class="span-2">Instructions<textarea id="entry-notes" rows="3">' + escapeHTML(data.instructions || "") + '</textarea></label><button class="danger-button span-2" id="delete-custom-exercise" type="button">Delete custom exercise</button>'
    };
    return null;
  }

  function valueOf(id) { const element = $("#entry-" + id); return element ? element.value : ""; }

  function saveEntryForm(event) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    const type = $("#entry-type").value;
    const profile = activeProfile();
    if (type === "sleep") upsertDateEntry(profile.sleep, {
      id: uid("sleep"), date: valueOf("date"), hours: number(valueOf("hours")), quality: valueOf("quality"), energy: valueOf("energy"), soreness: valueOf("soreness"), recovery: valueOf("recovery"), notes: valueOf("notes")
    });
    if (type === "food") upsertDateEntry(profile.food, {
      id: uid("food"), date: valueOf("date"), amount: valueOf("amount"), calories: number(valueOf("calories")), protein: number(valueOf("protein")), carbs: number(valueOf("carbs")), fat: number(valueOf("fat")), water: number(valueOf("water")), meals: valueOf("meals"), notes: valueOf("notes")
    });
    if (type === "goal") profile.goals.push({
      id: uid("goal"), name: valueOf("name"), category: valueOf("category"), unit: valueOf("unit"), startValue: number(valueOf("start")), targetValue: number(valueOf("target")), currentValue: number(valueOf("current")), startDate: valueOf("start-date"), targetDate: valueOf("target-date"), notes: valueOf("notes")
    });
    if (type === "goal-edit") {
      const goal = profile.goals.find(function (item) { return item.id === valueOf("id"); });
      if (goal) Object.assign(goal, { name: valueOf("name"), category: valueOf("category"), unit: valueOf("unit"), startValue: number(valueOf("start")), targetValue: number(valueOf("target")), currentValue: number(valueOf("current")), startDate: valueOf("start-date"), targetDate: valueOf("target-date"), notes: valueOf("notes") });
    }
    if (type === "reminder") profile.reminders.push({ id: uid("reminder"), name: valueOf("name"), category: valueOf("category"), date: valueOf("date"), time: valueOf("time"), notes: valueOf("notes"), dismissed: false });
    if (type === "record") profile.records.push({ id: uid("record"), name: valueOf("name"), type: valueOf("category"), value: number(valueOf("value")), unit: valueOf("unit"), date: valueOf("date"), notes: valueOf("notes"), automatic: false });
    if (type === "profile") {
      const created = makeProfile(valueOf("name"));
      state.profiles[created.id] = created;
      state.activeProfileId = created.id;
      applyPreferences();
    }
    if (type === "rename-profile") {
      const target = state.profiles[valueOf("id")];
      if (target) target.name = valueOf("name").trim();
    }
    if (type === "custom") profile.customExercises.push({
      id: uid("custom"), name: valueOf("name"), category: valueOf("category"), primaryMuscle: valueOf("muscle"), secondaryMuscles: [], equipment: valueOf("equipment"), measurement: valueOf("measurement"), instructions: valueOf("notes"), custom: true
    });
    if (type === "custom-edit") {
      const custom = profile.customExercises.find(function (exercise) { return exercise.id === valueOf("id"); });
      if (custom) Object.assign(custom, { name: valueOf("name"), category: valueOf("category"), primaryMuscle: valueOf("muscle"), equipment: valueOf("equipment"), measurement: valueOf("measurement"), instructions: valueOf("notes") });
    }
    saveState();
    $("#entry-dialog").close();
    renderAll();
    if ($("#exercise-dialog").open) renderExerciseLibrary();
    showToast(type === "profile" ? "Profile created." : type === "custom" ? "Custom exercise added." : "Entry saved.");
  }

  function upsertDateEntry(collection, entry) {
    const index = collection.findIndex(function (item) { return item.date === entry.date; });
    if (index >= 0) { entry.id = collection[index].id; collection[index] = entry; } else collection.push(entry);
  }

  function progressCutoff() {
    const value = $("#progress-range").value;
    return value === "all" ? null : addDays(startOfDay(new Date()), -Number(value) + 1);
  }

  function renderProgress() {
    const profile = activeProfile();
    if (!profile) return;
    const cutoff = progressCutoff();
    const workouts = profile.workouts.filter(function (workout) { return !cutoff || parseDateKey(workout.date) >= cutoff; });
    const completed = workouts.filter(function (workout) { return workout.status === "completed"; });
    const missed = workouts.filter(function (workout) { return workout.status === "missed"; });
    const rate = workouts.length ? Math.round((completed.length / workouts.length) * 100) : 0;
    const streaks = workoutStreaks(profile.workouts);
    const volume = completed.reduce(function (total, workout) {
      return total + workout.exercises.reduce(function (sum, exercise) {
        return sum + (exercise.actualSets || []).filter(function (set) { return set.complete; }).reduce(function (subtotal, set) { return subtotal + number(set.weight) * number(set.reps); }, 0);
      }, 0);
    }, 0);
    const stats = [
      [completed.length, "Completed"], [rate + "%", "Completion rate"], [streaks.current, "Current streak"], [formatNumber(volume), "Training volume"]
    ];
    $("#stat-grid").innerHTML = stats.map(function (stat) { return '<article class="stat-card"><strong>' + stat[0] + '</strong><span>' + stat[1] + "</span></article>"; }).join("");
    renderActivityChart(profile.workouts);
    renderGoals();
    renderRecords();
  }

  function renderActivityChart(workouts) {
    const start = addDays(startOfWeek(new Date()), -42);
    const weeks = Array.from({ length: 7 }, function (_, index) {
      const weekStart = addDays(start, index * 7);
      const weekEnd = addDays(weekStart, 6);
      return { label: weekStart.toLocaleDateString(undefined, { month: "short", day: "numeric" }), count: workouts.filter(function (workout) { const date = parseDateKey(workout.date); return workout.status === "completed" && date >= weekStart && date <= weekEnd; }).length };
    });
    const max = Math.max(1, ...weeks.map(function (week) { return week.count; }));
    $("#activity-chart").innerHTML = weeks.map(function (week) {
      const height = week.count ? Math.max(8, (week.count / max) * 100) : 2;
      return '<div class="bar-column" title="' + week.count + ' completed"><div class="bar" style="height:' + height + '%"></div><span>' + escapeHTML(week.label.split(" ")[0]) + "</span></div>";
    }).join("");
    $("#activity-chart").setAttribute("aria-label", "Completed workouts by week: " + weeks.map(function (week) { return week.label + ", " + week.count; }).join("; "));
  }

  function workoutStreaks(workouts) {
    const dates = Array.from(new Set(workouts.filter(function (workout) { return workout.status === "completed"; }).map(function (workout) { return workout.date; }))).sort();
    let longest = 0, run = 0, previous = null;
    dates.forEach(function (key) {
      if (previous && addDaysKey(previous, 1) === key) run += 1; else run = 1;
      longest = Math.max(longest, run);
      previous = key;
    });
    let current = 0;
    let cursor = formatDateKey(new Date());
    if (!dates.includes(cursor)) cursor = addDaysKey(cursor, -1);
    while (dates.includes(cursor)) { current += 1; cursor = addDaysKey(cursor, -1); }
    return { current: current, longest: longest };
  }

  function renderGoals() {
    const goals = activeProfile().goals;
    $("#goal-list").innerHTML = goals.length ? goals.map(function (goal) {
      const denominator = number(goal.targetValue) - number(goal.startValue);
      const percent = denominator ? clamp(Math.round(((number(goal.currentValue) - number(goal.startValue)) / denominator) * 100), 0, 100) : 0;
      return '<article class="goal-item"><div class="goal-header"><div><strong>' + escapeHTML(goal.name) + '</strong><small>' + formatNumber(goal.currentValue) + " of " + formatNumber(goal.targetValue) + " " + escapeHTML(goal.unit) + '</small></div><div><button class="mini-button" type="button" data-edit-goal="' + goal.id + '" aria-label="Edit ' + escapeHTML(goal.name) + '">•••</button><button class="mini-button" type="button" data-delete-goal="' + goal.id + '" aria-label="Delete ' + escapeHTML(goal.name) + '">×</button></div></div><div class="progress-track" role="progressbar" aria-valuenow="' + percent + '" aria-valuemin="0" aria-valuemax="100"><div class="progress-fill" style="width:' + percent + '%"></div></div></article>';
    }).join("") : '<div class="empty-state"><strong>No goals yet</strong><span>Create a target you can measure.</span></div>';
  }

  function renderRecords() {
    const records = activeProfile().records.slice().sort(function (a, b) { return b.date.localeCompare(a.date); });
    $("#record-list").innerHTML = records.length ? records.slice(0, 12).map(function (record) {
      return '<article class="record-item"><div><strong>' + escapeHTML(record.name) + '</strong><small>' + escapeHTML(record.type) + " · " + dateLabel(record.date, { month: "short", day: "numeric" }) + '</small></div><div><div class="record-value">' + formatNumber(record.value) + " " + escapeHTML(record.unit) + '</div><button class="text-button" type="button" data-delete-record="' + record.id + '">Remove</button></div></article>';
    }).join("") : '<div class="empty-state"><strong>No records yet</strong><span>Records can be added manually or recognized from completed sets.</span></div>';
  }

  function deleteItem(collection, id, title) {
    confirmAction(title, "This cannot be undone.", function () {
      activeProfile()[collection] = activeProfile()[collection].filter(function (item) { return item.id !== id; });
      saveState();
      renderProgress();
      showToast("Deleted.");
    });
  }

  function renderProfile() {
    const profile = activeProfile();
    if (!profile) return;
    renderHeader();
    $("#theme-select").value = profile.preferences.theme || "system";
    $("#profile-list").innerHTML = Object.values(state.profiles).map(function (item) {
      const active = item.id === state.activeProfileId;
      return '<article class="profile-row' + (active ? " active" : "") + '"><span class="profile-mini-avatar">' + initials(item.name) + '</span><button class="profile-name-button" type="button" data-profile-action="switch" data-id="' + item.id + '">' + escapeHTML(item.name) + (active ? " · Current" : "") + '</button><button class="mini-button" type="button" data-profile-action="menu" data-id="' + item.id + '" aria-label="Edit ' + escapeHTML(item.name) + '">•••</button></article>';
    }).join("");
    $("#accent-picker").innerHTML = Object.keys(ACCENTS).map(function (key) {
      return '<button class="accent-swatch" style="--swatch:' + ACCENTS[key].value + '" type="button" role="radio" aria-label="' + key + ' accent" aria-checked="' + String((profile.preferences.accent || "sage") === key) + '" data-accent="' + key + '"></button>';
    }).join("");
    updateNotificationStatus();
  }

  function handleProfileAction(action, id) {
    const target = state.profiles[id];
    if (!target) return;
    if (action === "switch") {
      state.activeProfileId = id;
      saveState();
      applyPreferences();
      selectedDate = formatDateKey(new Date());
      calendarDate = new Date();
      renderAll();
      showToast("Switched to " + target.name + ".");
      return;
    }
    if (action === "menu") {
      openProfileMenu(target);
    }
  }

  function openProfileMenu(profile) {
    $("#entry-type").value = "rename-profile";
    openEntryDialog("rename-profile", profile);
    const fields = $("#entry-fields");
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "danger-button span-2";
    deleteButton.textContent = "Delete this profile";
    deleteButton.addEventListener("click", function () {
      if (Object.keys(state.profiles).length === 1) {
        showToast("Create another profile before deleting this one.");
        return;
      }
      confirmAction("Delete " + profile.name + "?", "All workouts, goals, and logs in this local profile will be permanently removed.", function () {
        delete state.profiles[profile.id];
        if (state.activeProfileId === profile.id) state.activeProfileId = Object.keys(state.profiles)[0];
        saveState();
        $("#entry-dialog").close();
        applyPreferences();
        renderAll();
        showToast("Profile deleted.");
      });
    });
    fields.appendChild(deleteButton);
  }

  function applyPreferences() {
    const profile = activeProfile();
    if (!profile) return;
    const preference = profile.preferences || (profile.preferences = { theme: "system", accent: "sage" });
    if (preference.theme === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.dataset.theme = preference.theme;
    const accent = ACCENTS[preference.accent] || ACCENTS.sage;
    document.documentElement.style.setProperty("--accent", accent.value);
    document.documentElement.style.setProperty("--accent-rgb", accent.rgb);
    document.documentElement.style.setProperty("--accent-strong", accent.strong);
    const themeMeta = $('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = preference.theme === "dark" ? "#101412" : "#f6f8f6";
  }

  function changeTheme(event) {
    activeProfile().preferences.theme = event.target.value;
    saveState();
    applyPreferences();
  }

  function changeAccent(key) {
    if (!ACCENTS[key]) return;
    activeProfile().preferences.accent = key;
    saveState();
    applyPreferences();
    renderProfile();
  }

  function exportProfile() {
    const profile = activeProfile();
    const payload = {
      app: "Fitness Calendar",
      formatVersion: 1,
      exportedAt: new Date().toISOString(),
      profile: clone(profile)
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "fitness-calendar-" + profile.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + formatDateKey(new Date()) + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Backup downloaded.");
  }

  function importProfile(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const payload = JSON.parse(reader.result);
        if (!payload || payload.app !== "Fitness Calendar" || !payload.profile || !Array.isArray(payload.profile.workouts)) throw new Error("Unsupported backup");
        const imported = payload.profile;
        imported.id = uid("profile");
        imported.name = (imported.name || "Imported profile") + " (imported)";
        imported.preferences = imported.preferences || { theme: "system", accent: "sage" };
        imported.templates = imported.templates || [];
        imported.goals = imported.goals || [];
        imported.sleep = imported.sleep || [];
        imported.food = imported.food || [];
        imported.records = imported.records || [];
        imported.reminders = imported.reminders || [];
        imported.customExercises = imported.customExercises || [];
        state.profiles[imported.id] = imported;
        state.activeProfileId = imported.id;
        saveState();
        applyPreferences();
        renderAll();
        showToast("Backup imported as a new profile.");
      } catch (error) {
        showToast("That file is not a valid Fitness Calendar backup.");
      }
    };
    reader.readAsText(file);
  }

  function updateNotificationStatus() {
    const element = $("#notification-status");
    if (!("Notification" in window)) element.textContent = "Not supported in this browser";
    else if (Notification.permission === "granted") element.textContent = "Allowed; may not work while closed";
    else if (Notification.permission === "denied") element.textContent = "Blocked in browser settings";
    else element.textContent = "Optional; may not work while closed";
  }

  function requestNotifications() {
    if (!("Notification" in window)) return showToast("Notifications are not supported here.");
    if (Notification.permission === "denied") return showToast("Notifications are blocked in your browser settings.");
    Notification.requestPermission().then(function (permission) {
      updateNotificationStatus();
      if (permission === "granted") {
        new Notification("Fitness Calendar", { body: "Notifications are enabled while supported by your browser.", icon: "assets/icon-192.png" });
        showToast("Notifications enabled.");
      } else showToast("Notifications were not enabled.");
    });
  }

  function renderReminderBanner() {
    const banner = $("#reminder-banner");
    const profile = activeProfile();
    if (!profile) { banner.hidden = true; return; }
    const nowKey = formatDateKey(new Date());
    const due = profile.reminders.filter(function (reminder) { return !reminder.dismissed && reminder.date <= nowKey; });
    const scheduledToday = profile.workouts.filter(function (workout) { return workout.date === nowKey && workout.status === "scheduled"; });
    const needsSleep = !profile.sleep.some(function (entry) { return entry.date === nowKey; });
    let message = "";
    if (due.length) message = due[0].name + (due.length > 1 ? " · " + (due.length - 1) + " more reminder" + (due.length === 2 ? "" : "s") : "");
    else if (scheduledToday.length) message = scheduledToday.length + " workout" + (scheduledToday.length === 1 ? "" : "s") + " scheduled today.";
    else if (new Date().getHours() >= 19 && needsSleep) message = "Evening check-in: add sleep when you’re ready.";
    banner.textContent = message;
    banner.hidden = !message;
  }

  init();
})();
