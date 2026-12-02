import { PHISH_MESSAGES, type PhishMessage } from "./phish";

export type EncounterChoice = {
  text: string;
  correct: boolean;
  feedback: string;
};

export type CyberEncounter = {
  id: string;
  kind: "email" | "malware" | "taxonomy";
  title: string;
  sender?: string;
  subject?: string;
  message: string;
  prompt: string;
  choices: EncounterChoice[];
  objective: string;
};

export type EncounterSchedule = {
  lastEncounterAt: number;
  distanceSinceEncounter: number;
  distanceTarget: number;
};

export const ENCOUNTER_COOLDOWN_MS = 90_000;
export const ENCOUNTER_DISTANCE_MIN = 520;
export const ENCOUNTER_DISTANCE_MAX = 900;

const MALWARE_ENCOUNTERS: CyberEncounter[] = [
  {
    id: "pop-up-and-high-cpu",
    kind: "malware",
    title: "The Sick Workstation",
    message: "A workstation suddenly runs slowly, its fan is loud, and unexpected pop-ups appear. A fictional endpoint alert also shows an unfamiliar process using unusually high CPU. These symptoms are clues, not proof of malware.",
    prompt: "What is the safest first response?",
    objective: "Security+ · endpoint symptoms and incident response",
    choices: [
      { text: "Record the alert details, follow the endpoint response plan, and ask security support to review the process.", correct: true, feedback: "Good response. Preserve useful evidence and use the approved process before taking disruptive action." },
      { text: "Download a cleanup tool from the first pop-up and run it as administrator.", correct: false, feedback: "Unexpected pop-ups are not trusted sources. Do not install tools from them or grant extra privileges." },
      { text: "Delete every file that looks unfamiliar and erase the event log.", correct: false, feedback: "Deleting files and logs can destroy evidence and damage the workstation. Document and escalate instead." },
    ],
  },
  {
    id: "unknown-phone-connection",
    kind: "malware",
    title: "The Unknown Device Alert",
    message: "A work laptop reports that a new personal phone was connected. The alert proves a connection happened; it does not prove that the phone is infected or that data was copied.",
    prompt: "What should the analyst do first?",
    objective: "Security+ · endpoint security and device handling",
    choices: [
      { text: "Record the device and time, then follow workplace policy and ask support to review available device events.", correct: true, feedback: "Correct. Establish what happened from the evidence and use the organization's device-handling procedure." },
      { text: "Assume it is malware and immediately wipe the laptop.", correct: false, feedback: "The evidence does not establish malware. A wipe may disrupt work and remove information responders need." },
      { text: "Ignore it because the employee only meant to charge the phone.", correct: false, feedback: "Intent does not show whether a data connection occurred. Check the alert and follow policy." },
    ],
  },
  {
    id: "locked-team-files",
    kind: "malware",
    title: "Files Won't Open",
    message: "A fictional team share suddenly contains files that will not open, and one workstation displays a ransom note. The team has not yet verified the scope or cause.",
    prompt: "Which first action best protects the organization and the evidence?",
    objective: "Security+ · ransomware response and recovery",
    choices: [
      { text: "Follow the response plan to contain affected systems, preserve evidence, and involve the incident-response team.", correct: true, feedback: "Correct. Containment can limit spread while evidence is preserved for investigation and safe recovery." },
      { text: "Pay immediately, then reconnect the share to see whether it works.", correct: false, feedback: "Payment does not guarantee recovery. Reconnecting before investigation may worsen the impact." },
      { text: "Erase the ransom note and logs before reporting the incident.", correct: false, feedback: "Those records may help responders understand the incident. Preserve them and escalate." },
    ],
  },
];

const TAXONOMY_ENCOUNTERS: CyberEncounter[] = [
  {
    id: "suspicious-sign-in-request",
    kind: "taxonomy",
    title: "Threat Taxonomy · Inbox Clue",
    message: "A message claims your account will be closed in ten minutes unless you sign in through an unfamiliar link.",
    prompt: "Which threat family best describes the main tactic?",
    objective: "Security+ · distinguish social engineering from technical attack types",
    choices: [
      { text: "Social engineering · phishing", correct: true, feedback: "Correct. The message uses deception and urgency to persuade a person to reveal credentials." },
      { text: "Malware · ransomware", correct: false, feedback: "No files are being encrypted or held for payment in this description." },
      { text: "Network attack · denial of service", correct: false, feedback: "The message does not describe flooding or blocking a service." },
      { text: "Web exploit · SQL injection", correct: false, feedback: "There is no evidence that input is changing a database query." },
      { text: "Password attack · brute force", correct: false, feedback: "The scenario describes a deceptive request, not repeated automated guesses." },
    ],
  },
  {
    id: "unfamiliar-process",
    kind: "taxonomy",
    title: "Threat Taxonomy · Endpoint Clue",
    message: "A fictional workstation shows an unfamiliar program that encrypts local documents and displays a payment demand.",
    prompt: "Which threat family best matches the described behavior?",
    objective: "Security+ · identify malware behavior",
    choices: [
      { text: "Malware · ransomware", correct: true, feedback: "Correct. Ransomware encrypts or blocks access to data and demands payment. Report and follow the response plan; do not try to negotiate alone." },
      { text: "Social engineering · phishing", correct: false, feedback: "A phishing message can be an entry method, but the described behavior is file encryption and a payment demand." },
      { text: "Password attack · brute force", correct: false, feedback: "The scenario describes impact on files, not repeated password guesses." },
      { text: "Network attack · denial of service", correct: false, feedback: "This describes local file access being blocked, not a service flooded with traffic." },
      { text: "Web exploit · SQL injection", correct: false, feedback: "Nothing here shows database query manipulation." },
    ],
  },
];

function shuffled<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

function encounterFromMessage(message: PhishMessage, random: () => number): CyberEncounter {
  const choices = [
    { text: message.action, correct: true, feedback: message.explanation },
    { text: "Reply with your password or sign-in code to confirm your identity.", correct: false, feedback: "Never send passwords or one-time codes in response to an unexpected message." },
    { text: "Open the link or attachment to check whether the message is real.", correct: false, feedback: "Do not test a suspicious link. Verify using a contact method or website you already trust." },
  ];
  return {
    id: `phishing-${message.id}`,
    kind: "email",
    title: "SOC Inbox · Message Needs Review",
    sender: message.sender,
    subject: message.preview,
    message: message.body,
    prompt: "Choose the safest next action.",
    choices: shuffled(choices, random),
    objective: "Security+ · social engineering and safe verification",
  };
}

export function randomDistanceTarget(random: () => number = Math.random): number {
  return Math.round(ENCOUNTER_DISTANCE_MIN + random() * (ENCOUNTER_DISTANCE_MAX - ENCOUNTER_DISTANCE_MIN));
}

export function createEncounterSchedule(now: number, random: () => number = Math.random): EncounterSchedule {
  return {
    lastEncounterAt: now,
    distanceSinceEncounter: 0,
    distanceTarget: randomDistanceTarget(random),
  };
}

export function isEncounterSchedule(value: unknown): value is EncounterSchedule {
  if (!value || typeof value !== "object") return false;
  const schedule = value as Record<string, unknown>;
  return typeof schedule.lastEncounterAt === "number"
    && Number.isFinite(schedule.lastEncounterAt)
    && schedule.lastEncounterAt >= 0
    && typeof schedule.distanceSinceEncounter === "number"
    && Number.isFinite(schedule.distanceSinceEncounter)
    && schedule.distanceSinceEncounter >= 0
    && typeof schedule.distanceTarget === "number"
    && Number.isFinite(schedule.distanceTarget)
    && schedule.distanceTarget >= ENCOUNTER_DISTANCE_MIN
    && schedule.distanceTarget <= ENCOUNTER_DISTANCE_MAX;
}

export function advanceEncounterSchedule(
  schedule: EncounterSchedule,
  walkedDistance: number,
): EncounterSchedule {
  const validDistance = Number.isFinite(walkedDistance) ? Math.max(0, walkedDistance) : 0;
  return {
    ...schedule,
    distanceSinceEncounter: schedule.distanceSinceEncounter + validDistance,
  };
}

export function isEncounterReady(schedule: EncounterSchedule, now: number): boolean {
  return now - schedule.lastEncounterAt >= ENCOUNTER_COOLDOWN_MS
    && schedule.distanceSinceEncounter >= schedule.distanceTarget;
}

export function completeEncounterSchedule(
  schedule: EncounterSchedule,
  now: number,
  random: () => number = Math.random,
): EncounterSchedule {
  return createEncounterSchedule(now, random);
}

export function pickCyberEncounter(
  random: () => number = Math.random,
  messages: PhishMessage[] = PHISH_MESSAGES,
): CyberEncounter {
  const options = [
    ...messages.map((message) => () => encounterFromMessage(message, random)),
    ...MALWARE_ENCOUNTERS.map((encounter) => () => ({
      ...encounter,
      choices: shuffled(encounter.choices, random),
    })),
    ...TAXONOMY_ENCOUNTERS.map((encounter) => () => ({
      ...encounter,
      choices: shuffled(encounter.choices, random),
    })),
  ];
  const index = Math.min(options.length - 1, Math.floor(random() * options.length));
  const selected = options[index];
  if (!selected) throw new Error("No cyber awareness encounters are available.");
  return selected();
}
