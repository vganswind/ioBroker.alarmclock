"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var utils = __toESM(require("@iobroker/adapter-core"));
var import_constants = require("./constants");
var import_createstatesobjects = require("./createstatesobjects");
class Alarmclock extends utils.Adapter {
  /** Interval for updating countdowns */
  updateCountdownsInterval;
  /** Interval for updating sunrise */
  updateSunriseInterval;
  /** Interval for alert check */
  evaluateStateInterval;
  /** Array of alarm times */
  alarmStates = ["06:00", "06:00", "06:00", "06:00", "06:00", "08:00", "08:30", "10:30", "09:30"];
  /** Time of alert start */
  alarmStartTime = null;
  /** Aktueller Status des Weckers */
  runtime_state = import_constants.STATE.ERROR;
  /** Zeitpunkt des nächsten Alarms */
  runtime_nextAlarm = void 0;
  /** Zeitpunkt des nächsten Voralarms */
  runtime_nextPreAlarm = void 0;
  /** Zeitpunkt des Ende der Schlummerfunktion */
  runtime_snoozeUntil = void 0;
  /** Aktivierungsstatus des Weckers */
  config_enabled = false;
  /** Den Nächsten Alarm ignorieren */
  config_skipNext = false;
  /** Die Voralarmzeit in Minuten */
  config_preAlarmMinutes = 25;
  /** Die Schlummerzeit in Minuten */
  config_snoozeMinutes = 9;
  /** Array of state usage items */
  stateUsageItems = [];
  /** Flag indicating if the next alarm is on a workday */
  workdayAlert = false;
  /**
   * Der Klassen Konstruktor.
   *
   * @param options Optionen der Klasse
   */
  constructor(options = {}) {
    super({
      ...options,
      name: "alarmclock"
    });
    this.on("ready", this.onReady.bind(this));
    this.on("stateChange", this.onStateChange.bind(this));
    this.on("message", this.onMessage.bind(this));
    this.on("unload", this.onUnload.bind(this));
  }
  /**
   * Is called when databases are connected and adapter received configuration.
   */
  async onReady() {
    var _a, _b, _c, _d, _e, _f;
    await (0, import_createstatesobjects.createStatesObjects)(this);
    this.subscribeStates("action.snooze");
    this.subscribeStates("action.stop");
    this.subscribeStates("config.enabled");
    this.subscribeStates("config.preAlarmMinutes");
    this.subscribeStates("config.skipNext");
    this.subscribeStates("config.snoozeMinutes");
    this.subscribeStates("schedule.monday");
    this.subscribeStates("schedule.tuesday");
    this.subscribeStates("schedule.wednesday");
    this.subscribeStates("schedule.thursday");
    this.subscribeStates("schedule.friday");
    this.subscribeStates("schedule.saturday");
    this.subscribeStates("schedule.sunday");
    this.subscribeStates("schedule.vacation");
    this.subscribeStates("schedule.holiday");
    this.config_enabled = ((_a = await this.getStateAsync("config.enabled")) == null ? void 0 : _a.val) === true || false;
    this.config_preAlarmMinutes = Number(((_b = await this.getStateAsync("config.preAlarmMinutes")) == null ? void 0 : _b.val) || 25);
    this.config_skipNext = ((_c = await this.getStateAsync("config.skipNext")) == null ? void 0 : _c.val) === true || false;
    this.config_snoozeMinutes = Number(((_d = await this.getStateAsync("config.snoozeMinutes")) == null ? void 0 : _d.val) || 10);
    this.runtime_state = ((_f = (_e = await this.getStateAsync("runtime.state")) == null ? void 0 : _e.val) == null ? void 0 : _f.toString()) || import_constants.STATE.DISABLED;
    const nextAlarm_state = await this.getStateAsync("runtime.nextAlarm");
    this.runtime_nextAlarm = (nextAlarm_state == null ? void 0 : nextAlarm_state.val) ? new Date(nextAlarm_state.val.toString()) : void 0;
    const nextPreAlarm_state = await this.getStateAsync("runtime.nextPreAlarm");
    this.runtime_nextPreAlarm = (nextPreAlarm_state == null ? void 0 : nextPreAlarm_state.val) ? new Date(nextPreAlarm_state.val.toString()) : void 0;
    const snoozeUntil_state = await this.getStateAsync("runtime.snoozeUntil");
    this.runtime_snoozeUntil = (snoozeUntil_state == null ? void 0 : snoozeUntil_state.val) ? new Date(snoozeUntil_state.val.toString()) : void 0;
    for (let i = 1; i <= 5; i++) {
      this.subscribeStates(`template.${i}_load`);
      this.subscribeStates(`template.${i}_save`);
    }
    if (!this.config.mqttTopic || this.config.mqttTopic === "") {
      this.config.mqttTopic = "alarmclock";
    }
    for (let i = 0; i <= 8; i++) {
      await this.readAlarmTime(i);
    }
    this.log.debug(`Alarm states: ${JSON.stringify(this.alarmStates)}`);
    if (this.config.vacationInstance && this.config.vacationInstance !== "" && this.config.vacationEvents && this.config.vacationEvents.length > 0) {
      this.subscribeForeignStates(`${this.config.vacationInstance}.data.table`);
      this.addStateUsageItem(
        `${this.config.vacationInstance}.data.table`,
        ["trigger", "read"],
        ["Urlaubskalender"]
      );
    }
    if (this.config.holidayInstance && this.config.holidayInstance !== "") {
      this.subscribeForeignStates(`${this.config.holidayInstance}.today.boolean`);
      this.subscribeForeignStates(`${this.config.holidayInstance}.tomorrow.boolean`);
      this.addStateUsageItem(
        `${this.config.holidayInstance}.today.boolean`,
        ["trigger", "read"],
        ["Feiertagskalender"]
      );
      this.addStateUsageItem(
        `${this.config.holidayInstance}.tomorrow.boolean`,
        ["trigger", "read"],
        ["Feiertagskalender"]
      );
    }
    if (this.config.publicHolidaysInstance && this.config.publicHolidaysInstance !== "") {
      this.subscribeForeignStates(`${this.config.publicHolidaysInstance}.today.isHoliday`);
      this.subscribeForeignStates(`${this.config.publicHolidaysInstance}.tomorrow.isHoliday`);
      this.addStateUsageItem(
        `${this.config.publicHolidaysInstance}.today.isHoliday`,
        ["trigger", "read"],
        ["Feiertagskalender"]
      );
      this.addStateUsageItem(
        `${this.config.publicHolidaysInstance}.tomorrow.isHoliday`,
        ["trigger", "read"],
        ["Feiertagskalender"]
      );
    }
    if (this.config.appointmentInstance && this.config.appointmentInstance !== "" && this.config.appointmentEvents && this.config.appointmentEvents.length > 0) {
      this.subscribeForeignStates(`${this.config.appointmentInstance}.data.table`);
      this.addStateUsageItem(
        `${this.config.appointmentInstance}.data.table`,
        ["trigger", "read"],
        ["Weckerkalender"]
      );
    }
    if (this.config.mqttInstance && this.config.mqttInstance !== "" && this.config.mqttTopic && this.config.mqttTopic !== "") {
      const key = `${this.config.mqttInstance}.${this.config.mqttTopic}`.replaceAll("/", ".");
      this.subscribeForeignStates(`${key}.action.enabled`);
      this.subscribeForeignStates(`${key}.action.skipNext`);
      this.subscribeForeignStates(`${key}.action.snooze`);
      this.subscribeForeignStates(`${key}.action.stop`);
      this.subscribeForeignStates(`${key}.action.preAlarmMinutes`);
      this.subscribeForeignStates(`${key}.action.snoozeMinutes`);
      this.subscribeForeignStates(`${key}.action.monday`);
      this.subscribeForeignStates(`${key}.action.tuesday`);
      this.subscribeForeignStates(`${key}.action.wednesday`);
      this.subscribeForeignStates(`${key}.action.thursday`);
      this.subscribeForeignStates(`${key}.action.friday`);
      this.subscribeForeignStates(`${key}.action.saturday`);
      this.subscribeForeignStates(`${key}.action.sunday`);
      this.subscribeForeignStates(`${key}.action.holiday`);
      this.subscribeForeignStates(`${key}.action.vacation`);
      const link = `#tab-objects/select/${this.namespace}`;
      this.addStateUsageItem(`${key}.action.enabled`, ["trigger"], ["MQTT-IO", "Alarm aktivieren"], link);
      this.addStateUsageItem(`${key}.action.skipNext`, ["trigger"], ["MQTT-IO", "Alarm \xFCberspringen"], link);
      this.addStateUsageItem(`${key}.action.snooze`, ["trigger"], ["MQTT-IO", "Alarm pausieren"], link);
      this.addStateUsageItem(`${key}.action.stop`, ["trigger"], ["MQTT-IO", "Alarm stoppen"], link);
      this.addStateUsageItem(`${key}.action.preAlarmMinutes`, ["trigger"], ["MQTT-IO", "Voralarmzeit"], link);
      this.addStateUsageItem(`${key}.action.snoozeMinutes`, ["trigger"], ["MQTT-IO", "Snoozezeit"], link);
      this.addStateUsageItem(`${key}.action.monday`, ["trigger"], ["MQTT-IO", "Weckzeit am Montag"], link);
      this.addStateUsageItem(`${key}.action.tuesday`, ["trigger"], ["MQTT-IO", "Weckzeit am Dienstag"], link);
      this.addStateUsageItem(`${key}.action.wednesday`, ["trigger"], ["MQTT-IO", "Weckzeit am Mittwoch"], link);
      this.addStateUsageItem(`${key}.action.thursday`, ["trigger"], ["MQTT-IO", "Weckzeit am Donnerstag"], link);
      this.addStateUsageItem(`${key}.action.friday`, ["trigger"], ["MQTT-IO", "Weckzeit am Freitag"], link);
      this.addStateUsageItem(`${key}.action.saturday`, ["trigger"], ["MQTT-IO", "Weckzeit am Samstag"], link);
      this.addStateUsageItem(`${key}.action.sunday`, ["trigger"], ["MQTT-IO", "Weckzeit am Sonntag"], link);
      this.addStateUsageItem(`${key}.action.holiday`, ["trigger"], ["MQTT-IO", "Weckzeit am Feiertag"], link);
      this.addStateUsageItem(`${key}.action.vacation`, ["trigger"], ["MQTT-IO", "Weckzeit im Urlaub"], link);
      for (let i = 1; i <= 5; i++) {
        this.subscribeForeignStates(`${key}.action.template_${i}_load`);
        this.subscribeForeignStates(`${key}.action.template_${i}_save`);
        this.addStateUsageItem(
          `${key}.action.template_${i}_load`,
          ["trigger"],
          ["MQTT-IO", `Wecker-Vorlage ${i} laden`],
          link
        );
        this.addStateUsageItem(
          `${key}.action.template_${i}_save`,
          ["trigger"],
          ["MQTT-IO", `Wecker-Vorlage ${i} speichern`],
          link
        );
        this.addStateUsageItem(
          `${key}.template.${i}_data`,
          ["write"],
          ["MQTT-IO", `Wecker-Vorlage ${i}`],
          link
        );
      }
      if (this.config.mqttDateFormat || this.config.mqttDateFormat === "") {
        this.config.mqttDateFormat = "DD.MM.YYYY hh:mm:ss";
      }
      this.addStateUsageItem(`${key}.runtime.active`, ["write"], ["MQTT-IO", "Alarm ist aktiv"], link);
      this.addStateUsageItem(
        `${key}.runtime.countdownAlarm`,
        ["write"],
        ["MQTT-IO", "Countdown bis zum Alarm"],
        link
      );
      this.addStateUsageItem(
        `${key}.runtime.countdownAlarmText`,
        ["write"],
        ["MQTT-IO", "Formatierter Countdown bis zum Alarm"],
        link
      );
      this.addStateUsageItem(
        `${key}.runtime.countdownPreAlarm`,
        ["write"],
        ["MQTT-IO", "Formatierter Countdown bis zum Voralarm"],
        link
      );
      this.addStateUsageItem(
        `${key}.runtime.countdownPreAlarmText`,
        ["write"],
        ["MQTT-IO", "Formatierter Countdown bis zum Voralarm"],
        link
      );
      this.addStateUsageItem(
        `${key}.runtime.countdownSnooze`,
        ["write"],
        ["MQTT-IO", "Formatierter Countdown bis zum Snooze"],
        link
      );
      this.addStateUsageItem(
        `${key}.runtime.countdownSnoozeText`,
        ["write"],
        ["MQTT-IO", "Formatierter Countdown bis zum Snooze"],
        link
      );
      this.addStateUsageItem(`${key}.runtime.nextAlarm`, ["write"], ["MQTT-IO", "N\xE4chster Alarm"], link);
      this.addStateUsageItem(`${key}.runtime.nextPreAlarm`, ["write"], ["MQTT-IO", "N\xE4chster Voralarm"], link);
      this.addStateUsageItem(`${key}.runtime.snoozeUntil`, ["write"], ["MQTT-IO", "Snooze bis"], link);
      this.addStateUsageItem(
        `${key}.runtime.sleepTimeMode`,
        ["write"],
        ["MQTT-IO", "Restzeit Schlafmodus"],
        link
      );
      this.addStateUsageItem(`${key}.runtime.state`, ["write"], ["MQTT-IO", "Weckerstatus"], link);
      this.addStateUsageItem(
        `${key}.runtime.sunriseBrightness`,
        ["write"],
        ["MQTT-IO", "Lichtwecker Helligkeit"],
        link
      );
      this.addStateUsageItem(
        `${key}.runtime.workdayAlert`,
        ["write"],
        ["MQTT-IO", "Ist der Wecker an einem Arbeitstag?"],
        link
      );
      this.addStateUsageItem(`${key}.schedule.monday`, ["write"], ["MQTT-IO", "Weckzeit am Montag"], link);
      this.addStateUsageItem(`${key}.schedule.tuesday`, ["write"], ["MQTT-IO", "Weckzeit am Dienstag"], link);
      this.addStateUsageItem(`${key}.schedule.wednesday`, ["write"], ["MQTT-IO", "Weckzeit am Mittwoch"], link);
      this.addStateUsageItem(`${key}.schedule.thursday`, ["write"], ["MQTT-IO", "Weckzeit am Donnerstag"], link);
      this.addStateUsageItem(`${key}.schedule.friday`, ["write"], ["MQTT-IO", "Weckzeit am Freitag"], link);
      this.addStateUsageItem(`${key}.schedule.saturday`, ["write"], ["MQTT-IO", "Weckzeit am Samstag"], link);
      this.addStateUsageItem(`${key}.schedule.sunday`, ["write"], ["MQTT-IO", "Weckzeit am Sonntag"], link);
      this.addStateUsageItem(`${key}.schedule.holiday`, ["write"], ["MQTT-IO", "Weckzeit am Feiertag"], link);
      this.addStateUsageItem(`${key}.schedule.vacation`, ["write"], ["MQTT-IO", "Weckzeit im Urlaub"], link);
      this.addStateUsageItem(`${key}.statistics.alarmCount`, ["write"], ["MQTT-IO", "Anzahl der Alarme"], link);
      this.addStateUsageItem(
        `${key}.statistics.averageWakeDelay`,
        ["write"],
        ["MQTT-IO", "Durchschnittliche Aufwachverz\xF6gerung"],
        link
      );
      this.addStateUsageItem(
        `${key}.statistics.bestWakeDelay`,
        ["write"],
        ["MQTT-IO", "Beste Aufwachverz\xF6gerung"],
        link
      );
      this.addStateUsageItem(`${key}.statistics.errorCount`, ["write"], ["MQTT-IO", "Fehleranzahl"], link);
      this.addStateUsageItem(`${key}.statistics.lastAlarm`, ["write"], ["MQTT-IO", "Letzter Alarm"], link);
      this.addStateUsageItem(
        `${key}.statistics.lastWakeDelay`,
        ["write"],
        ["MQTT-IO", "Letzte Aufwachverz\xF6gerung"],
        link
      );
      this.addStateUsageItem(`${key}.statistics.lastWakeup`, ["write"], ["MQTT-IO", "Letzte Aufwachzeit"], link);
      this.addStateUsageItem(`${key}.statistics.preAlarmCount`, ["write"], ["MQTT-IO", "Voralarmanzahl"], link);
      this.addStateUsageItem(
        `${key}.statistics.snoozeCount`,
        ["write"],
        ["MQTT-IO", "Anzahl der Schlummerphasen"],
        link
      );
      this.addStateUsageItem(
        `${key}.statistics.stopCount`,
        ["write"],
        ["MQTT-IO", "Anzahl der gestoppten Alarme"],
        link
      );
      this.addStateUsageItem(
        `${key}.statistics.worstWakeDelay`,
        ["write"],
        ["MQTT-IO", "Schlimmste Aufwachverz\xF6gerung"],
        link
      );
      this.addStateUsageItem(`${key}.config.enabled`, ["write"], ["MQTT-IO", "Alarm aktivieren"], link);
      this.addStateUsageItem(`${key}.config.skipNext`, ["write"], ["MQTT-IO", "Alarm \xFCberspringen"], link);
      this.addStateUsageItem(`${key}.config.snoozeMinutes`, ["write"], ["MQTT-IO", "Schlummerzeit"], link);
      this.addStateUsageItem(`${key}.config.preAlarmMinutes`, ["write"], ["MQTT-IO", "Voralarmzeit"], link);
    }
    if (!this.config.sleepModeTimes || !Array.isArray(this.config.sleepModeTimes) || this.config.sleepModeTimes.length === 0 || !this.config.sleepModeTimes.every(
      (v) => v !== null && typeof v === "object" && Number.isFinite(v.minutes) && v.minutes >= 0
    )) {
      this.config.sleepModeTimes = [{ minutes: 600 }, { minutes: 540 }, { minutes: 480 }];
    }
    this.log.debug(
      `Sleep mode times: ${this.config.sleepModeTimes.map((v) => v.minutes).join(", ")}`
    );
    this.updateCountdownsInterval = this.setInterval(() => this.updateCountdowns(), import_constants.UPDATECOUNTDOWNSINTERVAL);
    this.updateSunriseInterval = this.setInterval(() => this.updateSunrise(), import_constants.UPDATESUNRISEINTERVAL);
    this.evaluateStateInterval = this.setInterval(() => this.evaluateState(), import_constants.EVALUATESTATEINTERVAL);
    await this.checkNewAlarmTime("onReady");
    await this.updateCountdowns();
    await this.updateSunrise(true);
    if (!this.config.maxWakeDelayHistory || this.config.maxWakeDelayHistory < 7) {
      this.config.maxWakeDelayHistory = 30;
    }
    if (this.config.actionEvents && this.config.actionEvents.length > 0) {
      this.config.actionEvents.filter((e) => e.enabled === true).forEach((e) => {
        this.addStateUsageItem(e.objectId, ["write"], ["Wecker-Status", e.type]);
      });
    }
    if (this.config.sunriseEvents && this.config.sunriseEvents.length > 0) {
      this.config.sunriseEvents.filter((e) => e.enabled === true).forEach((e) => {
        this.addStateUsageItem(e.objectId, ["write"], ["Lichtwecker"]);
      });
    }
    this.log.info("Adapter is ready and running.");
  }
  /**
   * Adds a state usage item.
   *
   * @param id The ID of the state.
   * @param access The access rights for the state.
   * @param where The location where the state is used.
   * @param link The link to the configuration.
   */
  addStateUsageItem(id, access, where, link = `#tab-instances/config/system.adapter.${this.namespace}`) {
    this.log.debug(`addStateUsageItem(${id}, ${JSON.stringify(access)}, ${JSON.stringify(where)}, ${link}`);
    this.stateUsageItems.push({
      id,
      access,
      where,
      link
    });
  }
  /**
   * Update the countdowns.
   */
  async updateCountdowns() {
    this.log.debug("updateCountdowns()");
    const now = /* @__PURE__ */ new Date();
    if (this.runtime_nextAlarm) {
      let rest = this.runtime_nextAlarm.getTime() - now.getTime();
      if (rest < 0) {
        rest = 0;
      }
      const sleepModeIndex = this.config.sleepModeTimes.findLastIndex(
        (value) => value.minutes > rest / 6e4
      );
      this.log.debug(
        `Next alarm: ${this.runtime_nextAlarm.toLocaleString()}, rest: ${Math.floor(rest / 6e4)} min, mode: ${sleepModeIndex + 1}`
      );
      await this.setCountdownTime("countdownAlarm", rest / 6e4);
      await this.setStateAndPublish("runtime.sleepTimeMode", sleepModeIndex + 1);
    }
    if (this.runtime_nextPreAlarm) {
      let rest = this.runtime_nextPreAlarm.getTime() - now.getTime();
      if (rest < 0) {
        rest = 0;
      }
      this.log.debug(
        `Next pre-alarm: ${this.runtime_nextPreAlarm.toLocaleString()}, rest: ${Math.floor(rest / 6e4)} min`
      );
      await this.setCountdownTime("countdownPreAlarm", rest / 6e4);
    }
    if (this.runtime_snoozeUntil) {
      let rest = this.runtime_snoozeUntil.getTime() - now.getTime();
      if (rest < 0) {
        rest = 0;
      }
      this.log.debug(
        `Snooze until: ${this.runtime_snoozeUntil.toLocaleString()}, rest: ${Math.floor(rest / 6e4)} min`
      );
      await this.setCountdownTime("countdownSnooze", rest / 6e4);
    }
  }
  /**
   * Setzt die Countdown-Zeit.
   *
   * @param key Der Schlüssel für die Zeit
   * @param minutes Die Minuten
   */
  async setCountdownTime(key, minutes) {
    await this.setStateAndPublish(`runtime.${key}`, Math.floor(minutes));
    await this.setStateAndPublish(`runtime.${key}Text`, this.formatMinutes2TimeString(minutes));
  }
  /**
   * Prüfung auf korrekte Uhrzeit
   *
   * @param time Uhrzeit im Format "HH:MM"
   * @param def Standardwert, der zurückgegeben wird, wenn die Uhrzeit ungültig ist
   * @returns Die überprüfte Uhrzeit im Format "HH:MM"
   */
  checkValidTime(time, def = "06:00") {
    if (time === void 0 || time === null || time.trim() === "") {
      this.log.warn(`Uhrzeit ist leer oder undefiniert, Standardwert wird verwendet: ${def}`);
      return def;
    }
    const isValidTime = /^([01]\d|2[0-3]):([0-5]\d)$/.test(time);
    if (isValidTime) {
      return time;
    }
    this.log.warn(`Ung\xFCltige Uhrzeit: ${time}`);
    return def;
  }
  /**
   * Setzten einer Uhrzeit der Weckzeit.
   *
   * @param date Die Weckzeit
   * @param time Uhrzeit im Format "HH:MM"
   */
  calcDateWithTime(date, time) {
    const [hours, minutes] = time.split(":").map(Number);
    date.setHours(hours, minutes, 0, 0);
  }
  /**
   * Prüfen und Setzten der Zeit des Weckers.
   *
   * @param name Der Grund der Aktualisierung
   */
  async checkNewAlarmTime(name = "") {
    this.log.debug(`checkNewAlarmTime(${name})`);
    if (this.config_enabled) {
      if (this.runtime_state === import_constants.STATE.TRIGGERED || this.runtime_state === import_constants.STATE.PREALARM || this.runtime_state === import_constants.STATE.SNOOZE) {
        this.log.debug(`abort checkNewAlarmTime: ${this.runtime_state}`);
        return;
      }
      const now = /* @__PURE__ */ new Date();
      const alarm = /* @__PURE__ */ new Date();
      alarm.setHours(0, 0, 0, 0);
      this.checkWeekday(alarm);
      await this.checkVacationEvents(alarm, true);
      await this.checkHolidayEvents(alarm, true);
      await this.checkPublicHolidayEvents(alarm, true);
      await this.checkAppointmentEvents(alarm);
      if (alarm < now) {
        this.log.debug("Alarm is lower then now. Running calc of tomorrow");
        alarm.setDate(alarm.getDate() + 1);
        this.checkWeekday(alarm);
        await this.checkVacationEvents(alarm, false);
        await this.checkHolidayEvents(alarm, false);
        await this.checkPublicHolidayEvents(alarm, false);
        await this.checkAppointmentEvents(alarm);
      }
      this.log.info(`Set new alarm: ${alarm.toLocaleString()}`);
      const pre = new Date(alarm);
      pre.setMinutes(pre.getMinutes() - this.config_preAlarmMinutes);
      await this.setDateStateAndPublish("runtime.nextPreAlarm", pre);
      this.runtime_nextPreAlarm = pre;
      await this.setDateStateAndPublish("runtime.nextAlarm", alarm);
      this.runtime_nextAlarm = alarm;
      await this.setStateAndPublish("runtime.workdayAlert", this.workdayAlert);
    } else {
      this.log.debug("Alarm is disabled, skipping new alarm time check.");
      await this.setDateStateAndPublish("runtime.nextPreAlarm", void 0);
      this.runtime_nextPreAlarm = void 0;
      await this.setDateStateAndPublish("runtime.nextAlarm", void 0);
      this.runtime_nextAlarm = void 0;
      await this.setDateStateAndPublish("runtime.snoozeUntil", void 0);
      this.runtime_snoozeUntil = void 0;
    }
  }
  /**
   * Setzten des Datums und Veröffentlichen.
   *
   * @param key Der Schlüssel für den Zustand
   * @param date Das Datum
   */
  async setDateStateAndPublish(key, date) {
    if (date) {
      await this.setState(key, date.toISOString(), true);
      this.sendToMqtt(key, this.formatDate(date, this.config.mqttDateFormat));
    } else {
      await this.setStateAndPublish(key, "");
    }
  }
  /**
   * Setzten des Zustands und Veröffentlichen.
   *
   * @param key Der Schlüssel für den Zustand
   * @param value Der Wert für den Zustand
   */
  async setStateAndPublish(key, value) {
    await this.setState(key, value, true);
    this.sendToMqtt(key, value);
  }
  /**
   * Setzten des Weckers nach dem Wochentag.
   *
   * @param alert Die Weckzeit
   */
  checkWeekday(alert) {
    this.log.debug(`checkWeekday(${alert.toLocaleString()})`);
    if (alert.getDay() === 0 || alert.getDay() === 6) {
      this.workdayAlert = false;
    } else {
      this.workdayAlert = true;
    }
    const id = (alert.getDay() + 6) % 7;
    this.calcDateWithTime(alert, this.alarmStates[id]);
    this.log.debug(`The alert date is ${alert.toLocaleDateString()}, time: ${this.alarmStates[id]}`);
  }
  /**
   * Überprüfung den Urlaubskalender.
   *
   * @param alert Die Weckzeit
   * @param today Prüfung des aktuellen Tags
   */
  async checkVacationEvents(alert, today = true) {
    this.log.debug(`checkVacationEvents(${alert.toLocaleString()})`);
    if (this.config.vacationInstance && this.config.vacationInstance !== "" && this.config.vacationEvents && this.config.vacationEvents.length > 0) {
      for (const event of this.config.vacationEvents) {
        if (!event.name || !event.enabled) {
          continue;
        }
        let key = "events.0.today";
        if (!today) {
          key = "events.1";
        }
        const vacationState = await this.getForeignStateAsync(
          `${this.config.vacationInstance}.${key}.${event.name}`
        );
        this.log.debug(`vacation check result: ${JSON.stringify(vacationState)}`);
        if ((vacationState == null ? void 0 : vacationState.val) === true) {
          this.log.debug(`Vacation event '${event.name}' active`);
          this.calcDateWithTime(alert, this.alarmStates[import_constants.ALARMTIME.VACATION]);
          this.workdayAlert = false;
          break;
        }
      }
    } else {
      this.log.debug("vacation check disabled");
    }
  }
  /**
   * Überprüfe den Feiertagskalender.
   *
   * @param alert Die Weckzeit
   * @param today Prüfung des aktuellen Tags
   */
  async checkHolidayEvents(alert, today = true) {
    this.log.debug(`checkHolidayEvents(${alert.toLocaleString()})`);
    if (this.config.holidayInstance && this.config.holidayInstance !== "") {
      let key = "today";
      if (!today) {
        key = "tomorrow";
      }
      const holidayState = await this.getForeignStateAsync(`${this.config.holidayInstance}.${key}.boolean`);
      this.log.debug(`holiday check result: ${JSON.stringify(holidayState)}`);
      if ((holidayState == null ? void 0 : holidayState.val) === true) {
        this.log.debug(`Holiday is active`);
        this.calcDateWithTime(alert, this.alarmStates[import_constants.ALARMTIME.HOLIDAY]);
        this.workdayAlert = false;
      }
    } else {
      this.log.debug("holiday check disabled");
    }
  }
  /**
   * Überprüfe den public-holidays-Kalender.
   *
   * @param alert Die Weckzeit
   * @param today Prüfung des aktuellen Tags
   */
  async checkPublicHolidayEvents(alert, today = true) {
    this.log.debug(`checkPublicHolidayEvents(${alert.toLocaleString()})`);
    if (this.config.publicHolidaysInstance && this.config.publicHolidaysInstance !== "") {
      let key = "today";
      if (!today) {
        key = "tomorrow";
      }
      const holidayState = await this.getForeignStateAsync(
        `${this.config.publicHolidaysInstance}.${key}.isHoliday`
      );
      this.log.debug(`holiday check result: ${JSON.stringify(holidayState)}`);
      if ((holidayState == null ? void 0 : holidayState.val) === true) {
        this.log.debug(`Holiday is active`);
        this.calcDateWithTime(alert, this.alarmStates[import_constants.ALARMTIME.HOLIDAY]);
        this.workdayAlert = false;
      }
    } else {
      this.log.debug("public-holidays check disabled");
    }
  }
  /**
   * Überprüfung den Weckerkalender.
   *
   * @param alert Die Weckzeit
   */
  async checkAppointmentEvents(alert) {
    this.log.debug(`checkAppointmentEvents(${alert.toLocaleString()})`);
    if (this.config.appointmentInstance && this.config.appointmentInstance !== "" && this.config.appointmentEvents && this.config.appointmentEvents.length > 0) {
      const date = alert.toISOString().slice(0, 10);
      const events = await this.getForeignStateAsync(`${this.config.appointmentInstance}.data.table`);
      if (events && events.val !== "") {
        try {
          const calendarEvents = JSON.parse(events.val);
          if (!Array.isArray(calendarEvents)) {
            this.log.debug(`Appointment calendar is not an array`);
            return;
          }
          for (const event of this.config.appointmentEvents) {
            if (!event.name || !event.enabled) {
              continue;
            }
            this.log.debug(`Appointment check: ${event.name}`);
            const eintrag = calendarEvents.find(
              (e) => e.event === event.name && e._date.startsWith(date)
            );
            if (eintrag !== void 0) {
              this.log.debug(`Appointment ${event.name} active`);
              this.calcDateWithTime(alert, this.formatDate(new Date(eintrag._date), "hh:mm"));
              if (event.isWorkday !== void 0) {
                this.workdayAlert = event.isWorkday;
              }
              break;
            }
          }
        } catch (error) {
          this.log.error(`Invalid appointment calendar JSON: ${error.message}`);
        }
      }
    } else {
      this.log.debug("appointment check disabled");
    }
  }
  /**
   * Berechnen der Helligkeit des Lichtweckers.
   *
   * @param force Aktualisierung erzwingen
   */
  async updateSunrise(force = false) {
    this.log.debug(`updateSunrise(${force})`);
    if (this.runtime_state !== import_constants.STATE.PREALARM && !force) {
      return;
    }
    if (this.runtime_nextPreAlarm && this.runtime_nextAlarm) {
      const total = this.runtime_nextAlarm.getTime() - this.runtime_nextPreAlarm.getTime();
      const elapsed = Date.now() - this.runtime_nextPreAlarm.getTime();
      let progress = 100;
      if (total > 0) {
        progress = elapsed / total * 100;
      }
      progress = Math.max(0, Math.min(progress, 100));
      this.log.debug(`sunriseProgress: ${progress} %`);
      await this.setState("runtime.sunriseProgress", progress, true);
      await this.setStateAndPublish(`runtime.sunriseBrightness`, Math.round(progress));
      if (this.config.sunriseEvents && this.config.sunriseEvents.length > 0) {
        this.config.sunriseEvents.filter((e) => e.enabled === true).forEach((e) => {
          let calc = e.max * progress / 100;
          if (e.invers === true) {
            calc = e.max - calc;
          }
          this.log.debug(`sunriseEvents set ${e.objectId} with '${Math.round(calc)}'`);
          this.setForeignState(e.objectId, Math.round(calc));
        });
      }
    }
  }
  /**
   * Erhöhe den Zählerwert.
   *
   * @param key Der Name des Wertes
   */
  async incrementStat(key) {
    var _a;
    this.log.debug(`incrementStat(${key})`);
    const value = Number(((_a = await this.getStateAsync(`statistics.${key}`)) == null ? void 0 : _a.val) || 0);
    await this.setStateAndPublish(`statistics.${key}`, value + 1);
  }
  /**
   * Setzten des Status des Weckers.
   *
   * @param state Der Status des Weckers
   */
  async handleState(state) {
    switch (state) {
      case import_constants.STATE.DISABLED:
        break;
      case import_constants.STATE.ARMED:
        await this.checkNewAlarmTime("STATE.ARMED");
        await this.updateCountdowns();
        break;
      case import_constants.STATE.PREALARM:
        await this.startPreAlarm();
        break;
      case import_constants.STATE.TRIGGERED:
        await this.startAlarm();
        break;
      case import_constants.STATE.SNOOZE:
        await this.updateCountdowns();
        break;
      case import_constants.STATE.STOPPED:
        await this.stopAlarm();
        await this.setAlarmState(import_constants.STATE.ARMED);
        await this.updateCountdowns();
        break;
      case import_constants.STATE.ERROR:
        await this.incrementStat("errorCount");
        break;
    }
    this.runningActionEvents(state);
  }
  /**
   * Ausführen des Pre-Alarms.
   */
  async startPreAlarm() {
    this.log.debug("startPreAlarm()");
    await this.incrementStat("preAlarmCount");
    await this.updateSunrise(true);
    this.log.info("PREALARM");
  }
  /**
   * Ausführen des Alarms.
   */
  async startAlarm() {
    this.log.debug(`startAlarm()`);
    if (!this.alarmStartTime) {
      this.alarmStartTime = Date.now();
      await this.setDateStateAndPublish("statistics.lastAlarm", /* @__PURE__ */ new Date());
    }
    await this.incrementStat("alarmCount");
    await this.setStateAndPublish("runtime.active", true);
    await this.setDateStateAndPublish("runtime.snoozeUntil", void 0);
    this.runtime_snoozeUntil = void 0;
    this.log.info("ALARM");
  }
  /**
   * Stoppen des Alarms
   */
  async stopAlarm() {
    this.log.debug(`stopAlarm()`);
    await this.incrementStat("stopCount");
    if (this.alarmStartTime) {
      const wakeDelay = Math.round((Date.now() - this.alarmStartTime) / 6e4);
      await this.setDateStateAndPublish("statistics.lastWakeup", /* @__PURE__ */ new Date());
      let history = [];
      const historyState = await this.getStateAsync("statistics.wakeDelayHistory");
      if (historyState == null ? void 0 : historyState.val) {
        try {
          history = JSON.parse(historyState.val.toString());
          if (!Array.isArray(history)) {
            history = [];
          }
          history = history.filter((value) => typeof value === "number" && value >= 0);
        } catch {
          history = [];
        }
      }
      history.push(wakeDelay);
      while (history.length > this.config.maxWakeDelayHistory) {
        history.shift();
      }
      const averageWakeDelay = history.reduce((a, b) => a + b, 0) / history.length;
      const bestWakeDelay = history.reduce((min, value) => Math.min(min, value), Number.MAX_SAFE_INTEGER);
      const worstWakeDelay = history.reduce((max, value) => Math.max(max, value), 0);
      await this.setState(`statistics.wakeDelayHistory`, JSON.stringify(history), true);
      await this.setStateAndPublish("statistics.averageWakeDelay", averageWakeDelay);
      await this.setStateAndPublish("statistics.lastWakeDelay", wakeDelay);
      await this.setStateAndPublish("statistics.bestWakeDelay", bestWakeDelay);
      await this.setStateAndPublish("statistics.worstWakeDelay", worstWakeDelay);
    }
    this.alarmStartTime = null;
    await this.setStateAndPublish("runtime.active", false);
    await this.setDateStateAndPublish("runtime.snoozeUntil", void 0);
    this.runtime_snoozeUntil = void 0;
  }
  /**
   * Setzten des Status des Weckers.
   *
   * @param newState Der neue Status des Weckers
   */
  async setAlarmState(newState) {
    this.log.debug(`setAlarmState(${newState})`);
    if (this.runtime_state === newState) {
      return;
    }
    await this.setStateAndPublish("runtime.state", newState);
    this.log.debug(`${this.runtime_state} -> ${newState}`);
    this.runtime_state = newState;
    await this.handleState(newState);
  }
  /**
   * Überprüfen des Status des Weckers.
   */
  async evaluateState() {
    try {
      const now = Date.now();
      if (this.runtime_state === import_constants.STATE.SNOOZE && this.runtime_snoozeUntil && now >= this.runtime_snoozeUntil.getTime() && !this.config_skipNext) {
        await this.setAlarmState(import_constants.STATE.TRIGGERED);
        return;
      }
      if (this.runtime_state === import_constants.STATE.ARMED && this.runtime_nextPreAlarm && now >= this.runtime_nextPreAlarm.getTime() && !this.config_skipNext) {
        await this.setAlarmState(import_constants.STATE.PREALARM);
        return;
      }
      if ((this.runtime_state === import_constants.STATE.ARMED || this.runtime_state === import_constants.STATE.PREALARM) && this.runtime_nextAlarm && now >= this.runtime_nextAlarm.getTime() && !this.config_skipNext) {
        await this.setAlarmState(import_constants.STATE.TRIGGERED);
      }
    } catch (error) {
      this.log.error(`Error during evaluateState: ${error.message}`);
      await this.setAlarmState(import_constants.STATE.ERROR);
    }
  }
  /**
   * Aktiviren des Schlummer-Modus.
   */
  async activateSnooze() {
    this.log.debug("activateSnooze()");
    if (this.runtime_state === import_constants.STATE.TRIGGERED || this.runtime_state === import_constants.STATE.PREALARM) {
      this.runtime_snoozeUntil = new Date(Date.now() + this.config_snoozeMinutes * 6e4);
      await this.setDateStateAndPublish("runtime.snoozeUntil", this.runtime_snoozeUntil);
      await this.incrementStat("snoozeCount");
      await this.setAlarmState(import_constants.STATE.SNOOZE);
    }
  }
  /**
   * Is called when adapter shuts down - callback has to be called under any circumstances!
   *
   * @param callback Callback function
   */
  onUnload(callback) {
    try {
      this.clearInterval(this.updateCountdownsInterval);
      this.clearInterval(this.updateSunriseInterval);
      this.clearInterval(this.evaluateStateInterval);
      callback();
    } catch (error) {
      this.log.error(`Error during unloading: ${error.message}`);
      callback();
    }
  }
  /**
   * Hilfsfunktion zum Überprüfen der Eingabe einer neuen Weckzeit.
   *
   * @param id Id der Weckzeit, 'alarmStates[id]'
   * @param state Der ioBroker.State
   * @throws {Error} Wenn die Alarm-ID ungültig ist.
   */
  async checkStateUpdateNewAlarmTime(id, state) {
    var _a;
    this.log.debug(`checkStateUpdateNewAlarmTime(${id}, ${JSON.stringify(state)})`);
    if (id < 0 || id > 8) {
      throw new Error(`Ung\xFCltige Alarm-ID: ${id}`);
    }
    if (state.ack === false) {
      this.log.debug(`New wake-up time for ${import_constants.ALARMNAMES[id]}: ${state.val}`);
      this.alarmStates[id] = this.checkValidTime((_a = state.val) == null ? void 0 : _a.toString(), this.alarmStates[id]);
      await this.setStateAndPublish(`schedule.${import_constants.ALARMNAMES[id]}`, this.alarmStates[id]);
    } else {
      await this.checkNewAlarmTime(`schedule.${import_constants.ALARMNAMES[id]}`);
    }
  }
  /**
   * Einlesen der Weckzeiten aus den State-Objekten in den lokalen Speicher.
   *
   * @param id Id der Weckzeit, 'alarmStates[id]'
   * @throws {Error} Wenn die Alarm-ID ungültig ist.
   */
  async readAlarmTime(id) {
    var _a;
    this.log.debug(`readAlarmTime(${id})`);
    if (id < 0 || id > 8) {
      throw new Error(`Ung\xFCltige Alarm-ID: ${id}`);
    }
    const state = await this.getStateAsync(`schedule.${import_constants.ALARMNAMES[id]}`);
    if (state && state.val !== "") {
      this.alarmStates[id] = this.checkValidTime((_a = state.val) == null ? void 0 : _a.toString(), this.alarmStates[id]);
      this.sendToMqtt(`schedule.${import_constants.ALARMNAMES[id]}`, this.alarmStates[id]);
    }
  }
  /**
   * Formatieren eines Zeitwerts anhand der Minuten.
   *
   * @param min Die Minutenanzahl
   * @returns Der Formatierte Zeitwert (HH:mm)
   */
  formatMinutes2TimeString(min) {
    if (typeof min !== "number" || isNaN(min)) {
      throw new Error("Input must be a valid number.");
    }
    const seconds = Math.abs(min) * 60;
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds % 3600 / 60);
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }
  /**
   * onStateChange des AlarmClock-Adapters.
   *
   * @param id State ID
   * @param state State object
   * @returns Ob die State-ID gefunden wurde
   */
  async onAlarmClockStateChange(id, state) {
    this.log.debug(`onAlarmClockStateChange: ${id} changed: ${state.val} (ack = ${state.ack})`);
    let found = true;
    switch (id) {
      case `${this.namespace}.schedule.monday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.MONDAY, state);
        break;
      case `${this.namespace}.schedule.tuesday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.TUESDAY, state);
        break;
      case `${this.namespace}.schedule.wednesday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.WEDNESDAY, state);
        break;
      case `${this.namespace}.schedule.thursday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.THURSDAY, state);
        break;
      case `${this.namespace}.schedule.friday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.FRIDAY, state);
        break;
      case `${this.namespace}.schedule.saturday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.SATURDAY, state);
        break;
      case `${this.namespace}.schedule.sunday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.SUNDAY, state);
        break;
      case `${this.namespace}.schedule.vacation`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.VACATION, state);
        break;
      case `${this.namespace}.schedule.holiday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.HOLIDAY, state);
        break;
      case `${this.namespace}.action.snooze`:
        if (state.ack === false) {
          await this.activateSnooze();
          await this.setState("action.snooze", false, true);
        }
        break;
      case `${this.namespace}.action.stop`:
        if (state.ack === false) {
          await this.setAlarmState(import_constants.STATE.STOPPED);
          await this.setState("action.stop", false, true);
        }
        break;
      case `${this.namespace}.config.enabled`:
        this.config_enabled = state.val === true;
        if (state.val) {
          await this.setAlarmState(import_constants.STATE.ARMED);
        } else {
          await this.setAlarmState(import_constants.STATE.DISABLED);
        }
        await this.checkNewAlarmTime("config.enabled");
        this.sendToMqtt("config.enabled", state.val);
        break;
      case `${this.namespace}.config.preAlarmMinutes`:
        this.config_preAlarmMinutes = Number(state.val || 25);
        await this.checkNewAlarmTime("config.preAlarmMinutes");
        this.sendToMqtt("config.preAlarmMinutes", state.val);
        break;
      case `${this.namespace}.config.skipNext`:
        this.config_skipNext = state.val === true;
        await this.checkNewAlarmTime("config.skipNext");
        this.sendToMqtt("config.skipNext", state.val);
        break;
      case `${this.namespace}.config.snoozeMinutes`:
        this.config_snoozeMinutes = Number(state.val || 10);
        await this.checkNewAlarmTime("config.snoozeMinutes");
        this.sendToMqtt("config.snoozeMinutes", state.val);
        break;
      case `${this.namespace}.template.1_load`:
        if (state.ack === false) {
          await this.templateLoad(1);
          await this.setState("template.1_load", false, true);
        }
        break;
      case `${this.namespace}.template.1_save`:
        if (state.ack === false) {
          await this.templateSave(1);
          await this.setState("template.1_save", false, true);
        }
        break;
      case `${this.namespace}.template.2_load`:
        if (state.ack === false) {
          await this.templateLoad(2);
          await this.setState("template.2_load", false, true);
        }
        break;
      case `${this.namespace}.template.2_save`:
        if (state.ack === false) {
          await this.templateSave(2);
          await this.setState("template.2_save", false, true);
        }
        break;
      case `${this.namespace}.template.3_load`:
        if (state.ack === false) {
          await this.templateLoad(3);
          await this.setState("template.3_load", false, true);
        }
        break;
      case `${this.namespace}.template.3_save`:
        if (state.ack === false) {
          await this.templateSave(3);
          await this.setState("template.3_save", false, true);
        }
        break;
      case `${this.namespace}.template.4_load`:
        if (state.ack === false) {
          await this.templateLoad(4);
          await this.setState("template.4_load", false, true);
        }
        break;
      case `${this.namespace}.template.4_save`:
        if (state.ack === false) {
          await this.templateSave(4);
          await this.setState("template.4_save", false, true);
        }
        break;
      case `${this.namespace}.template.5_load`:
        if (state.ack === false) {
          await this.templateLoad(5);
          await this.setState("template.5_load", false, true);
        }
        break;
      case `${this.namespace}.template.5_save`:
        if (state.ack === false) {
          await this.templateSave(5);
          await this.setState("template.5_save", false, true);
        }
        break;
      default:
        found = false;
    }
    return found;
  }
  /**
   * onStateChange des Feiertagskalender-Adapters.
   *
   * @param id State ID
   * @param state State object
   * @returns Ob die State-ID gefunden wurde
   */
  async onHolidayStateChange(id, state) {
    this.log.debug(`onHolidayStateChange: ${id} changed: ${state.val} (ack = ${state.ack})`);
    let found = true;
    switch (id) {
      case `${this.config.holidayInstance}.today.boolean`:
        await this.checkNewAlarmTime("holidayInstance.today");
        break;
      case `${this.config.holidayInstance}.tomorrow.boolean`:
        await this.checkNewAlarmTime("holidayInstance.tomorrow");
        break;
      default:
        found = false;
    }
    return found;
  }
  /**
   * onStateChange des public-holidays-Adapters.
   *
   * @param id State ID
   * @param state State object
   * @returns Ob die State-ID gefunden wurde
   */
  async onPublicHolidayStateChange(id, state) {
    this.log.debug(`onPublicHolidayStateChange: ${id} changed: ${state.val} (ack = ${state.ack})`);
    let found = true;
    switch (id) {
      case `${this.config.publicHolidaysInstance}.today.isHoliday`:
        await this.checkNewAlarmTime("publicHolidaysInstance.today");
        break;
      case `${this.config.publicHolidaysInstance}.tomorrow.isHoliday`:
        await this.checkNewAlarmTime("publicHolidaysInstance.tomorrow");
        break;
      default:
        found = false;
    }
    return found;
  }
  /**
   * onStateChange des Urlaubskalenders.
   *
   * @param id State ID
   * @param state State object
   * @returns Ob die State-ID gefunden wurde
   */
  async onVacationStateChange(id, state) {
    this.log.debug(`onVacationStateChange: ${id} changed: ${state.val} (ack = ${state.ack})`);
    let found = true;
    switch (id) {
      case `${this.config.vacationInstance}.data.table`:
        await this.checkNewAlarmTime("vacationInstance");
        break;
      default:
        found = false;
    }
    return found;
  }
  /**
   * onStateChange des Weckerkalender.
   *
   * @param id State ID
   * @param state State object
   * @returns Ob die State-ID gefunden wurde
   */
  async onAppointmentStateChange(id, state) {
    this.log.debug(`onAppointmentStateChange: ${id} changed: ${state.val} (ack = ${state.ack})`);
    let found = true;
    switch (id) {
      case `${this.config.appointmentInstance}.data.table`:
        await this.checkNewAlarmTime("appointmentInstance");
        break;
      default:
        found = false;
    }
    return found;
  }
  /**
   * onStateChange des MQTT-Broker.
   *
   * @param id State ID
   * @param state State object
   * @returns Ob die State-ID gefunden wurde
   */
  async onMqttBrokerStateChange(id, state) {
    this.log.debug(`onMqttBrokerStateChange: ${id} changed: ${state.val} (ack = ${state.ack})`);
    const key = `${this.config.mqttInstance}.${this.config.mqttTopic}`.replaceAll("/", ".");
    let found = true;
    const mqttState = {
      ...state,
      ack: false
    };
    switch (id) {
      case `${key}.action.monday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.MONDAY, mqttState);
        break;
      case `${key}.action.tuesday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.TUESDAY, mqttState);
        break;
      case `${key}.action.wednesday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.WEDNESDAY, mqttState);
        break;
      case `${key}.action.thursday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.THURSDAY, mqttState);
        break;
      case `${key}.action.friday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.FRIDAY, mqttState);
        break;
      case `${key}.action.saturday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.SATURDAY, mqttState);
        break;
      case `${key}.action.sunday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.SUNDAY, mqttState);
        break;
      case `${key}.action.vacation`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.VACATION, mqttState);
        break;
      case `${key}.action.holiday`:
        await this.checkStateUpdateNewAlarmTime(import_constants.ALARMTIME.HOLIDAY, mqttState);
        break;
      case `${key}.action.enabled`:
        await this.setState("config.enabled", state.val);
        break;
      case `${key}.action.skipNext`:
        await this.setState("config.skipNext", state.val);
        break;
      case `${key}.action.stop`:
        if (state.val) {
          await this.setState("action.stop", true);
          this.sendToMqtt("action.stop", false);
        }
        break;
      case `${key}.action.snooze`:
        if (state.val) {
          await this.setState("action.snooze", true);
          this.sendToMqtt("action.snooze", false);
        }
        break;
      case `${key}.action.preAlarmMinutes`:
        await this.setState("config.preAlarmMinutes", state.val);
        break;
      case `${key}.action.snoozeMinutes`:
        await this.setState("config.snoozeMinutes", state.val);
        break;
      case `${key}.action.template_1_load`:
        await this.templateLoad(1);
        break;
      case `${key}.action.template_1_save`:
        await this.templateSave(1);
        break;
      case `${key}.action.template_2_load`:
        await this.templateLoad(2);
        break;
      case `${key}.action.template_2_save`:
        await this.templateSave(2);
        break;
      case `${key}.action.template_3_load`:
        await this.templateLoad(3);
        break;
      case `${key}.action.template_3_save`:
        await this.templateSave(3);
        break;
      case `${key}.action.template_4_load`:
        await this.templateLoad(4);
        break;
      case `${key}.action.template_4_save`:
        await this.templateSave(4);
        break;
      case `${key}.action.template_5_load`:
        await this.templateLoad(5);
        break;
      case `${key}.action.template_5_save`:
        await this.templateSave(5);
        break;
      default:
        found = false;
    }
    return found;
  }
  /**
   * Senden eines Wertes an dem MQTT-Broker
   *
   * @param key Der Schlüssel des Topic
   * @param msg Die zu sendende Nachricht
   */
  sendToMqtt(key, msg) {
    this.log.debug(`sentToMqtt(${this.config.mqttTopic}.${key}, ${msg})`);
    if (this.config.mqttInstance && this.config.mqttInstance !== "") {
      this.sendTo(this.config.mqttInstance, "sendMessage2Client", {
        topic: `${this.config.mqttTopic}.${key}`.replaceAll(".", "/"),
        message: msg,
        retain: false
      });
    }
  }
  /**
   * Ausführen der Aktionen beim Status des Weckers.
   *
   * @param action Der Status des Weckers
   */
  runningActionEvents(action) {
    this.log.debug(`runningActionEvents(${action})`);
    if (this.config.actionEvents && this.config.actionEvents.length > 0) {
      this.config.actionEvents.filter((e) => e.type === action && e.enabled === true).forEach((e) => {
        this.log.debug(`action set ${e.objectId} with '${e.value}'`);
        this.setForeignState(e.objectId, e.value);
      });
    }
  }
  /**
   * Laden einer Wecker-Vorlage.
   *
   * @param id Die Id der Vorlage
   */
  async templateLoad(id) {
    var _a;
    this.log.debug(`templateLoad(${id})`);
    const data = ((_a = await this.getStateAsync(`template.${id}_data`)) == null ? void 0 : _a.val) || "";
    if (data && data !== "") {
      try {
        const json = JSON.parse(data);
        if (!Array.isArray(json)) {
          this.log.error(`Der Wert der Profilvorlage ist nicht korrekt: ${json}`);
          return;
        }
        if (json.length != 9) {
          this.log.error(`Die L\xE4nge des Profile ist nicht korrekt: ${json.length}`);
          return;
        }
        if (!json.every((t, _i) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) {
          this.log.error(`Der Wert der Profilvorlage enth\xE4lt fehlerhafte Daten: ${JSON.stringify(json)}`);
          return;
        }
        for (let i = 0; i < json.length; i++) {
          this.log.info(`item: ${i} => ${json[i]}`);
          this.alarmStates[i] = json[i];
          await this.setStateAndPublish(`schedule.${import_constants.ALARMNAMES[i]}`, this.alarmStates[i]);
        }
        await this.checkNewAlarmTime("templateLoad");
      } catch (error) {
        this.log.error(`Invalid template data JSON: ${error.message}`);
      }
    } else {
      this.log.error(`Der Wert der Profilvorlage ist fehlerhaft: ${data}`);
    }
  }
  /**
   * Speichern der Wecker-Vorlage.
   *
   * @param id Die Id der Vorlage
   */
  async templateSave(id) {
    this.log.debug(`templateSave(${id})`);
    await this.setStateAndPublish(`template.${id}_data`, JSON.stringify(this.alarmStates));
  }
  /**
   * Is called if a subscribed state changes.
   *
   * @param id State ID
   * @param state State object
   */
  async onStateChange(id, state) {
    if (state) {
      this.log.debug(`state ${id} changed: ${state.val} (ack = ${state.ack})`);
      let found = false;
      if (await this.onAlarmClockStateChange(id, state)) {
        found = true;
      }
      if (!found && this.config.holidayInstance && this.config.holidayInstance !== "") {
        if (await this.onHolidayStateChange(id, state)) {
          found = true;
        }
      }
      if (!found && this.config.publicHolidaysInstance && this.config.publicHolidaysInstance !== "") {
        if (await this.onPublicHolidayStateChange(id, state)) {
          found = true;
        }
      }
      if (!found && this.config.vacationInstance && this.config.vacationInstance !== "") {
        if (await this.onVacationStateChange(id, state)) {
          found = true;
        }
      }
      if (!found && this.config.appointmentInstance && this.config.appointmentInstance !== "") {
        if (await this.onAppointmentStateChange(id, state)) {
          found = true;
        }
      }
      if (!found && this.config.mqttInstance && this.config.mqttInstance !== "") {
        if (await this.onMqttBrokerStateChange(id, state)) {
          found = true;
        }
      }
      if (!found) {
        this.log.warn(`state id not known: ${id}`);
      }
    } else {
      this.log.debug(`state ${id} deleted`);
    }
  }
  /**
   * Some message was sent to this instance over message box. Used by email, pushover, text2speech, ...
   * Using this method requires "common.messagebox" property to be set to true in io-package.json
   *
   * @param obj Message object
   */
  onMessage(obj) {
    this.log.debug(`onMessage(${JSON.stringify(obj)})`);
    if (typeof obj === "object" && obj.message) {
      switch (obj.command) {
        case "getStateUsages":
          this.handleGetStateUsages(obj);
          break;
        default:
          this.log.warn(`Unknown message command: ${obj.command}`);
      }
    }
  }
  /**
   * Bearbeiten des getStateUsages-Request
   *
   * @param obj Message object
   */
  handleGetStateUsages(obj) {
    this.log.debug(`handleGetStateUsages(${JSON.stringify(obj)})`);
    let items;
    if (obj.message.ids && obj.message.ids !== "") {
      items = [];
      this.stateUsageItems.filter((e) => e.id == obj.message.ids).forEach((e) => {
        items.push(e);
      });
    } else {
      items = this.stateUsageItems;
    }
    this.log.debug(`stateUsages = ${JSON.stringify(items)}`);
    if (obj.callback) {
      this.sendTo(
        obj.from,
        obj.command,
        {
          version: 1,
          usages: items
        },
        obj.callback
      );
    }
  }
}
if (require.main !== module) {
  module.exports = (options) => new Alarmclock(options);
} else {
  (() => new Alarmclock())();
}
//# sourceMappingURL=main.js.map
