// TRP ScannerPro: a reference card of radio and medical dispatch codes, full screen; ✕ or back closes it.
import { escapeHtml as esc } from "/api/client.js";
import { $, openPanel } from "./app.js?v=1.2.3-4";
import { panels } from "./settings.js?v=1.2.3-4";

const TEN = [["10-0", "Caution"], ["10-1", "Signal Weak"], ["10-2", "Signal Good"], ["10-3", "Stop Transmitting"], ["10-4", "Affirmative (OK)"], ["10-5", "Relay (To)"], ["10-6", "Busy Unless Urgent"], ["10-7", "Out Of Service (On Break)"], ["10-8", "Back In Service"], ["10-9", "Say Again"], ["10-10", "Negative"], ["10-11", "Is ____ On Duty?"], ["10-12", "Stand By"], ["10-13", "Existing Conditions"], ["10-14", "Information"], ["10-15", "Message Delivered"], ["10-16", "Reply To Message"], ["10-17", "Enroute"], ["10-18", "Urgent"], ["10-19", "Station/headquarters"], ["10-20", "Location"], ["10-21", "Call ____ By Phone"], ["10-22", "Disregard"], ["10-23", "Arrived At Scene"], ["10-24", "Assignment Complete"], ["10-25", "Report To ____ (Meet)"], ["10-26", "Estimated Time Of Arrival"], ["10-27", "Driver Lic/Permit Info"], ["10-28", "Vehicle Ownership Info"], ["10-29", "Wants/Warrants Check"], ["10-30", "Danger/Caution"], ["10-31", "Pick Up ____"], ["10-32", "____ Units Needed"], ["10-33", "Help Me Quick"], ["10-34", "What Time Is It?"], ["10-35", "Message check"], ["10-36", "Security Check"], ["10-37", "Gang Activity"], ["10-38", "Computer Down"], ["10-39", "Urgent Use Lights & Siren(code 3)"], ["10-40", "Silent Run, No Lights(code 1)"], ["10-41", "Beginning Tour Of Duty"], ["10-42", "Ending Tour Of Duty"], ["10-43", "Shuttle"], ["10-44", "Permission To Leave"], ["10-45", "Animal Carcass At ____"], ["10-46", "Assist Motorist"], ["10-47", "Suspicious Vehicle/Person/Incident"], ["10-48", "Disturbing The Peace"], ["10-49", "Traffic Light Out At ____"], ["10-50", "Traffic Accident (PD, PI, F)"], ["10-51", "Wrecker Needed"], ["10-52", "Ambulance Needed"], ["10-53", "Traffic Control"], ["10-54", "Change To Channel ____"], ["10-55", "Intoxicated Driver"], ["10-56", "Intoxicated Pedestrian"], ["10-57", "Hit and Run (PD, PI, F)"], ["10-58", "Airplane Crash"], ["10-59", "Reckless Driver"], ["10-60", "Traffic Stop"], ["10-61", "Motor Inspection"], ["10-62", "Request Permission Car"], ["10-63", "Prepare To Copy"], ["10-64", "Vandalism"], ["10-65", "Juvenile Problem"], ["10-66", "Major Crime Alert"], ["10-67", "Paper Service"], ["10-68", "Runaway Juvenile"], ["10-69", "Missing Person"], ["10-70", "Fire Alarm"], ["10-71", "Nature Of Fire"], ["10-72", "Progress Report On Fire"], ["10-73", "Rape"], ["10-74", "Civil Disturbance"], ["10-75", "Domestic Problem"], ["10-76", "Meet Complainant"], ["10-77", "In Station"], ["10-78", "Back Up ____"], ["10-79", "Notify Coroner"], ["10-80", "Chase In Progress"], ["10-81", "Breathalyzer Report"], ["10-82", "Prisoner In Custody"], ["10-83", "Confidential Information"], ["10-84", "Visitors Present"], ["10-85", "Victim(s) Condition"], ["10-86", "Crime In Progress"], ["10-87", "Abandoned Car"], ["10-88", "Man With Gun"], ["10-89", "Bomb Threat"], ["10-90", "Bank Alarm At ____"], ["10-91", "Burglary"], ["10-92", "Theft"], ["10-93", "Unnecessary Use Of Radio"], ["10-94", "Contact Your Home"], ["10-95", "Out At Home"], ["10-96", "Mental Subject"], ["10-97", "Test Signal"], ["10-98", "Prison Break"], ["10-99", "Wanted/Stolen Indicated"]];
const CONDITION = [["Alpha", "Fair"], ["Bravo", "Poor"], ["Charlie", "Critical"], ["Delta", "Possible Fatality"], ["Echo", "Obvious Fatality"]];
const RESPONSE = [["Alpha", "BLS Cold"], ["Bravo", "BLS Hot"], ["Charlie", "ALS Hot, Nearest BLS Cold"], ["Delta", "ALS & BLS Hot"], ["Echo", "All responding units Hot"], ["Omega", "Public Service Call"]];
const MEDICAL = [["1", "ABDOMINAL PAIN / PROBLEMS"], ["2", "ALLERGIES (REACTIONS) / ENVENOMATIONS (STINGS,BITES)"], ["3", "ANIMAL BITES / ATTACKS"], ["4", "ASSAULT / SEXUAL ASSAULT"], ["5", "BACK PAIN (NON-TRAUMATIC OR NON-RECENT TRAUMA)"], ["6", "BREATHING PROBLEMS"], ["7", "BURNS (SCALDS) / EXPLOSION"], ["8", "CARBON MONOXIDE / INHALATION / HAZMAT"], ["9", "CARDIAC OR RESPIRATORY ARREST / DEATH"], ["10", "CHEST PAIN (NON-TRAUMATIC)"], ["11", "CHOKING"], ["12", "CONVULSIONS / SEIZURES"], ["13", "DIABETIC PROBLEMS"], ["14", "DROWNING (NEAR) / DIVING / SCUBA ACCIDENT"], ["15", "ELECTROCUTION / LIGHTNING"], ["16", "EYE PROBLEMS / INJURIES"], ["17", "FALLS"], ["18", "HEADACHE"], ["19", "HEART PROBLEMS / A.I.C.D."], ["20", "HEAT / COLD EXPOSURE"], ["21", "HEMORRHAGE / LACERATIONS"], ["22", "INACCESSIBLE INCIDENT / OTHER ENTRAPMENTS (NON VEHICLE)"], ["23", "OVERDOSE / POISONING (INGESTION)"], ["24", "PREGNANCY / CHILDBIRTH / MISCARRIAGE"], ["25", "PSYCHIATRIC / ABNORMAL BEHAVIOR / SUICIDE ATTEMPT"], ["26", "SICK PERSON (SPECIFIC DIAGNOSIS)"], ["27", "STAB / GUN SHOT / PENETRATING TRAUMA"], ["28", "STROKE"], ["29", "TRAFFIC / TRANSPORTATION ACCIDENT"], ["30", "TRAUMATIC INJURIES (SPECIFIC)"], ["31", "UNCONSCIOUS / FAINTING"], ["32", "UNKNOWN PROBLEM (MAN DOWN)"], ["33", "TRANSFER / INTERFACILITY / PALLIATIVE CARE"], ["34", "AUTOMATIC CRASH NOTIFICATION (ACN)"]];

const line = (code, text, extra = "") => `<div class="cd-row"><b>${esc(code)}</b><span>${esc(text)}${extra}</span></div>`;
function codesHtml() {
  const ten = TEN.map(([c, t]) => line(c, t, c === "10-85"
    ? `<span class="cd-sub">${CONDITION.map(([a, b]) => `<span>${esc(a)} = ${esc(b)}</span>`).join("")}</span>`
    : "")).join("");
  return `<nav class="cd-toc"><a href="#cd-ten">10-codes</a><a href="#cd-dispatch">Dispatch codes</a><a href="#cd-medical">Medical codes</a></nav>
    <h3 id="cd-ten">10-codes</h3>${ten}
    <h3 id="cd-dispatch">Dispatch codes</h3>
    <p class="panel-note">These are used for dispatching of medical calls. (BLS = Basic Life Support, ALS = Advanced Life Support)</p>
    ${RESPONSE.map(([c, t]) => line(c, t)).join("")}
    <h3 id="cd-medical">Medical codes</h3>
    ${MEDICAL.map(([c, t]) => line(c, t)).join("")}`;
}

function initCodes() {
  const el = document.createElement("div");
  el.id = "codesPanel";
  el.className = "overlay panel";
  el.hidden = true;
  el.innerHTML = `<div class="panel-head"><h2>Codes</h2><button class="icon-btn close" data-close="codesPanel" aria-label="Close">✕</button></div>
    <div class="panel-body codes">${codesHtml()}</div>`;
  document.body.append(el);
  panels.push("codesPanel");
  // The contents' links scroll within the card, leaving the back history alone.
  el.addEventListener("click", (ev) => {
    const a = ev.target.closest('a[href^="#cd-"]');
    if (!a) return;
    ev.preventDefault();
    $(a.getAttribute("href").slice(1))?.scrollIntoView({ block: "start" });
  });
}
function openCodes() {
  openPanel("codesPanel");
  $("codesPanel").querySelector(".panel-body").scrollTop = 0;
}

export { initCodes, openCodes };
