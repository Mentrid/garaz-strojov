/**
 * Fáza 1: Modul stavieb a Staveniska pre aplikáciu Garáž strojov.
 *
 * Definuje 9 postupných stavieb (BUILDINGS) s požiadavkami na čaty (`requiredCrews`)
 * a voliteľne na trofejné pečate (`requiredTrophies`), priradenie/uvoľnenie čiat,
 * overenie dokončenia a jednorazový bonus kapacity (+2 miesta pri prvom dokončení Detského ihriska)
 * vrátane prípravy slotu `maintenanceCrewId` pre Zlatý rámik.
 */

import { CREW_CARD_BY_ID, TROPHY_CARD_BY_ID } from './cards.js';

export const DEFAULT_CAPACITY_STATE = Object.freeze({
  baseSlots: 10,
  earnedBonusSlots: 0,
  purchasedSlots: 0,
  isUnlimited: false,
});

/**
 * 9 stavieb na Stavenisku zoradených od prvej (Detské ihrisko s odmenou +2 miesta) po Veľkú metropolu.
 */
export const BUILDINGS = Object.freeze([
  Object.freeze({
    id: 'detske-ihrisko',
    name: 'Detské ihrisko',
    emoji: '🛝',
    tier: 1,
    description: 'Pieskovisko, šmykľavka a hojdačky. Za prvé dokončenie získaš +2 miesta v garáži!',
    freeSlotsBonus: 2,
    requiredCrews: Object.freeze([
      Object.freeze({ cardId: 'vykopova-dvojka', count: 1 }),
    ]),
    requiredTrophies: Object.freeze(['prvy-ulovok']),
  }),
  Object.freeze({
    id: 'rodinny-dom',
    name: 'Rodinný dom',
    emoji: '🏡',
    tier: 2,
    description: 'Základy z betónu a výkop pre nový rodinný domček so záhradou.',
    freeSlotsBonus: 0,
    requiredCrews: Object.freeze([
      Object.freeze({ cardId: 'vykopova-dvojka', count: 1 }),
      Object.freeze({ cardId: 'betonari', count: 1 }),
    ]),
    requiredTrophies: Object.freeze([]),
  }),
  Object.freeze({
    id: 'dedinska-farma',
    name: 'Dedinská farma',
    emoji: '🚜',
    tier: 3,
    description: 'Veľká stodola, polia a drevo z lesa pripravené na sezónu.',
    freeSlotsBonus: 0,
    requiredCrews: Object.freeze([
      Object.freeze({ cardId: 'polna-cata', count: 1 }),
      Object.freeze({ cardId: 'lesna-cata', count: 1 }),
    ]),
    requiredTrophies: Object.freeze([]),
  }),
  Object.freeze({
    id: 'mestska-ulica',
    name: 'Mestská ulica',
    emoji: '🏙️',
    tier: 4,
    description: 'Nový asfalt, verejné osvetlenie vo výške a dokonale čisté chodníky v celom meste.',
    freeSlotsBonus: 0,
    requiredCrews: Object.freeze([
      Object.freeze({ cardId: 'cestari', count: 1 }),
      Object.freeze({ cardId: 'ciste-mesto', count: 1 }),
      Object.freeze({ cardId: 'vyskove-prace', count: 1 }),
    ]),
    requiredTrophies: Object.freeze([]),
  }),
  Object.freeze({
    id: 'nova-dialnica',
    name: 'Nová diaľnica',
    emoji: '🛣️',
    tier: 5,
    description: 'Štvorprúdová diaľnica vyžaduje výkop, nakládku štrku aj cestárov.',
    freeSlotsBonus: 0,
    requiredCrews: Object.freeze([
      Object.freeze({ cardId: 'vykopova-dvojka', count: 1 }),
      Object.freeze({ cardId: 'nakladacia-cata', count: 1 }),
      Object.freeze({ cardId: 'cestari', count: 1 }),
    ]),
    requiredTrophies: Object.freeze(['flotila-znacky']),
  }),
  Object.freeze({
    id: 'horske-stredisko',
    name: 'Horské stredisko',
    emoji: '🏔️',
    tier: 6,
    description: 'Zjazdovky, horské chaty a lanovky vysoko v horách.',
    freeSlotsBonus: 0,
    requiredCrews: Object.freeze([
      Object.freeze({ cardId: 'zimna-hliadka', count: 1 }),
      Object.freeze({ cardId: 'lesna-cata', count: 1 }),
      Object.freeze({ cardId: 'vyskove-prace', count: 1 }),
    ]),
    requiredTrophies: Object.freeze([]),
  }),
  Object.freeze({
    id: 'mrakodrap',
    name: 'Mrakodrap',
    emoji: '🏢',
    tier: 7,
    description: 'Výšková budova s betónovým jadrom, žeriavmi a zásobovaním materiálu.',
    freeSlotsBonus: 0,
    requiredCrews: Object.freeze([
      Object.freeze({ cardId: 'betonari', count: 1 }),
      Object.freeze({ cardId: 'vyskove-prace', count: 1 }),
      Object.freeze({ cardId: 'doprava-materialu', count: 1 }),
    ]),
    requiredTrophies: Object.freeze(['kral-jednej-znacky']),
  }),
  Object.freeze({
    id: 'horsky-tunel-a-priehrada',
    name: 'Horský tunel a priehrada',
    emoji: '🌉',
    tier: 8,
    description: 'Inžiniersky kolos pre najťažšiu techniku, betonárov a dopravu.',
    freeSlotsBonus: 0,
    requiredCrews: Object.freeze([
      Object.freeze({ cardId: 'tazka-stavbarska-trojka', count: 1 }),
      Object.freeze({ cardId: 'betonari', count: 1 }),
      Object.freeze({ cardId: 'doprava-materialu', count: 1 }),
    ]),
    requiredTrophies: Object.freeze(['prieskumnik-okolia']),
  }),
  Object.freeze({
    id: 'velka-metropola',
    name: 'Veľká metropola',
    emoji: '🌆',
    tier: 9,
    description: 'Vrcholná stavba pre majstra garáže – mesto budúcnosti.',
    freeSlotsBonus: 0,
    requiredCrews: Object.freeze([
      Object.freeze({ cardId: 'tazka-stavbarska-trojka', count: 1 }),
      Object.freeze({ cardId: 'vyskove-prace', count: 1 }),
      Object.freeze({ cardId: 'cestari', count: 1 }),
      Object.freeze({ cardId: 'doprava-materialu', count: 1 }),
    ]),
    requiredTrophies: Object.freeze(['velky-sef-garaze']),
  }),
]);

export const BUILDING_BY_ID = new Map(BUILDINGS.map((b) => [b.id, b]));

export function getBuildingById(buildingId) {
  if (!buildingId || typeof buildingId !== 'string') return null;
  return BUILDING_BY_ID.get(buildingId.trim()) || null;
}

function resolveUnlockedTrophyIds(trophies) {
  const unlocked = new Set();
  if (!trophies) return unlocked;
  if (trophies instanceof Set) {
    for (const id of trophies) {
      if (typeof id === 'string' && id.trim()) unlocked.add(id.trim());
    }
    return unlocked;
  }
  if (Array.isArray(trophies)) {
    for (const item of trophies) {
      if (typeof item === 'string' && item.trim()) {
        unlocked.add(item.trim());
      } else if (item && typeof item === 'object' && item.unlocked === true) {
        const id = String(item.id || item.cardId || '').trim();
        if (id) unlocked.add(id);
      }
    }
    return unlocked;
  }
  if (typeof trophies === 'object') {
    for (const [key, val] of Object.entries(trophies)) {
      if (val === true || (val && typeof val === 'object' && val.unlocked === true)) {
        unlocked.add(key);
      }
    }
  }
  return unlocked;
}

/**
 * Overí, či je možné priradiť konkrétnu čatu na danú stavbu:
 * - stavba aj čata musia existovať,
 * - čata musí byť voľná (`assignedBuildingId === null`),
 * - stavba musí požadovať daný `cardId` a mať preň ešte voľný slot.
 */
export function canAssignCrewToBuilding(crews = [], crewId, buildingId) {
  const building = getBuildingById(buildingId);
  if (!building) {
    return { ok: false, reason: 'Neznáma stavba.' };
  }
  if (!Array.isArray(crews) || !crewId) {
    return { ok: false, reason: 'Čata nebola nájdená.' };
  }
  const targetCrew = crews.find((c) => c && c.id === crewId);
  if (!targetCrew) {
    return { ok: false, reason: 'Čata nebola nájdená.' };
  }
  if (targetCrew.assignedBuildingId !== null && targetCrew.assignedBuildingId !== undefined) {
    return {
      ok: false,
      reason: 'Čata je už priradená k inej stavbe.',
    };
  }

  const requirement = building.requiredCrews.find((req) => req.cardId === targetCrew.cardId);
  if (!requirement) {
    return {
      ok: false,
      reason: 'Táto stavba nevyžaduje zvolený typ čaty.',
    };
  }

  const alreadyAssignedCount = crews.filter(
    (c) => c && c.assignedBuildingId === building.id && c.cardId === targetCrew.cardId
  ).length;
  if (alreadyAssignedCount >= requirement.count) {
    return {
      ok: false,
      reason: 'Všetky sloty pre tento typ čaty na stavbe sú už obsadené.',
    };
  }

  return { ok: true, reason: null };
}

/**
 * Priradí voľnú čatu (`assignedBuildingId === null`) na stavbu `buildingId`.
 * Vráti nové pole `crews` (immutabilne). Ak priradenie nie je povolené, vráti nezmenenú kópiu poľa.
 */
export function assignCrewToBuilding(crews = [], crewId, buildingId) {
  const list = Array.isArray(crews) ? crews : [];
  const check = canAssignCrewToBuilding(list, crewId, buildingId);
  if (!check.ok) {
    return list.map((c) => (c ? { ...c } : c));
  }
  const cleanBuildingId = String(buildingId).trim();
  return list.map((crew) =>
    crew && crew.id === crewId
      ? {
          ...crew,
          assignedBuildingId: cleanBuildingId,
        }
      : { ...crew }
  );
}

/**
 * Uvoľní čatu zo stavby späť do voľného stavu (`assignedBuildingId = null`).
 */
export function unassignCrewFromBuilding(crews = [], crewId) {
  const list = Array.isArray(crews) ? crews : [];
  return list.map((crew) =>
    crew && crew.id === crewId
      ? {
          ...crew,
          assignedBuildingId: null,
        }
      : { ...crew }
  );
}

/**
 * Vypočíta detailný progres rozostavanej stavby (splnené/chýbajúce čaty a trofeje).
 */
export function getBuildingProgress(buildingId, crews = [], trophies = []) {
  const building = getBuildingById(buildingId);
  if (!building) {
    return {
      building: null,
      crewsMet: false,
      trophiesMet: false,
      canComplete: false,
      crewRequirements: [],
      trophyRequirements: [],
      assignedCrewIds: [],
    };
  }

  const crewList = Array.isArray(crews) ? crews : [];
  const assignedToThis = crewList.filter((c) => c && c.assignedBuildingId === building.id);
  const unlockedTrophies = resolveUnlockedTrophyIds(trophies);

  const crewRequirements = building.requiredCrews.map((req) => {
    const matchedCrews = assignedToThis.filter((c) => c.cardId === req.cardId);
    const cardMeta = CREW_CARD_BY_ID.get(req.cardId) || null;
    return {
      cardId: req.cardId,
      cardName: cardMeta?.name || req.cardId,
      required: req.count,
      assigned: matchedCrews.length,
      assignedCrewIds: matchedCrews.map((c) => c.id),
      met: matchedCrews.length >= req.count,
    };
  });

  const trophyRequirements = (building.requiredTrophies || []).map((trophyId) => {
    const trophyMeta = TROPHY_CARD_BY_ID.get(trophyId) || null;
    return {
      trophyId,
      trophyName: trophyMeta?.name || trophyId,
      unlocked: unlockedTrophies.has(trophyId),
    };
  });

  const crewsMet = crewRequirements.every((r) => r.met);
  const trophiesMet = trophyRequirements.every((r) => r.unlocked);

  return {
    building,
    crewsMet,
    trophiesMet,
    canComplete: crewsMet && trophiesMet,
    crewRequirements,
    trophyRequirements,
    assignedCrewIds: assignedToThis.map((c) => c.id),
  };
}

/**
 * Overí, či má rozostavaná stavba všetky požadované priradené čaty a splnené trofeje.
 */
export function canCompleteBuilding(buildingId, crews = [], trophies = []) {
  return getBuildingProgress(buildingId, crews, trophies).canComplete;
}

function normalizeCapacityForState(rawCapacity) {
  const src = rawCapacity && typeof rawCapacity === 'object' ? rawCapacity : {};
  const baseSlots = Number.isFinite(Number(src.baseSlots)) && Number(src.baseSlots) >= 0
    ? Math.trunc(Number(src.baseSlots))
    : DEFAULT_CAPACITY_STATE.baseSlots;
  const earnedBonusSlots =
    Number.isFinite(Number(src.earnedBonusSlots)) && Number(src.earnedBonusSlots) >= 0
      ? Math.trunc(Number(src.earnedBonusSlots))
      : DEFAULT_CAPACITY_STATE.earnedBonusSlots;
  const purchasedSlots =
    Number.isFinite(Number(src.purchasedSlots)) && Number(src.purchasedSlots) >= 0
      ? Math.trunc(Number(src.purchasedSlots))
      : DEFAULT_CAPACITY_STATE.purchasedSlots;
  return {
    baseSlots,
    earnedBonusSlots,
    purchasedSlots,
    isUnlimited: Boolean(src.isUnlimited),
  };
}

/**
 * Dokončí rozostavanú stavbu:
 * - overí, či sú splnené všetky čaty a trofeje (`canCompleteBuilding`),
 * - zapíše stavbu do `completedBuildings` s pripraveným voliteľným slotom `maintenanceCrewId: null` pre Zlatý rámik,
 * - uvoľní všetky čaty priradené tejto stavbe (`assignedBuildingId = null`),
 * - pri PRVOM dokončení stavby s `freeSlotsBonus > 0` (napr. Detské ihrisko `+2`) jednorazovo pripočíta `earnedBonusSlots`.
 *
 * Vráti nový stav (immutabilne) vrátane metadát `completed` (`boolean`) a `bonusSlotsAwarded` (`number`).
 */
export function completeBuilding(
  state = {},
  buildingId,
  { trophies = null, completedAt = Date.now() } = {}
) {
  const building = getBuildingById(buildingId);
  const crews = Array.isArray(state?.crews) ? state.crews : [];
  const completedBuildings =
    state?.completedBuildings && typeof state.completedBuildings === 'object'
      ? { ...state.completedBuildings }
      : {};
  const capacity = normalizeCapacityForState(state?.capacity);
  const resolvedTrophies = trophies !== null ? trophies : state?.trophies || [];

  if (!building || !canCompleteBuilding(building.id, crews, resolvedTrophies)) {
    return {
      ...state,
      crews: crews.map((c) => ({ ...c })),
      completedBuildings,
      capacity,
      completed: false,
      bonusSlotsAwarded: 0,
    };
  }

  // Uvoľni všetky čaty priradené na túto stavbu späť do voľného stavu
  const releasedCrews = crews.map((crew) =>
    crew && crew.assignedBuildingId === building.id
      ? {
          ...crew,
          assignedBuildingId: null,
        }
      : { ...crew }
  );

  const prevRecord = completedBuildings[building.id] || null;
  const alreadyAwardedBonus = Boolean(prevRecord?.bonusAwarded);
  const bonusSlotsAwarded =
    !alreadyAwardedBonus && Number(building.freeSlotsBonus) > 0
      ? Math.trunc(Number(building.freeSlotsBonus))
      : 0;

  const nextCapacity = {
    ...capacity,
    earnedBonusSlots: capacity.earnedBonusSlots + bonusSlotsAwarded,
  };

  completedBuildings[building.id] = {
    buildingId: building.id,
    completedAt: Number(completedAt) || Date.now(),
    firstCompletedAt: Number(prevRecord?.firstCompletedAt) || Number(completedAt) || Date.now(),
    completionCount: (Number(prevRecord?.completionCount) || 0) + 1,
    bonusAwarded: alreadyAwardedBonus || bonusSlotsAwarded > 0,
    // Voliteľný slot pre údržbovú čatu -> Zlatý rámik (Fáza 2)
    maintenanceCrewId: prevRecord?.maintenanceCrewId ?? null,
    isGoldFrame: Boolean(prevRecord?.maintenanceCrewId),
  };

  return {
    ...state,
    crews: releasedCrews,
    completedBuildings,
    capacity: nextCapacity,
    completed: true,
    bonusSlotsAwarded,
    updatedAt: Number(completedAt) || Date.now(),
  };
}

/**
 * Voliteľný slot pre Zlatý rámik dokončenej stavby: priradí voľnú čatu na údržbu (`maintenanceCrewId`).
 */
export function assignMaintenanceCrewToBuilding(state = {}, buildingId, crewId) {
  const building = getBuildingById(buildingId);
  const crews = Array.isArray(state?.crews) ? state.crews : [];
  const completedBuildings =
    state?.completedBuildings && typeof state.completedBuildings === 'object'
      ? { ...state.completedBuildings }
      : {};
  const record = building ? completedBuildings[building.id] : null;
  if (!building || !record) {
    return { ...state, crews: crews.map((c) => ({ ...c })), completedBuildings };
  }

  const targetCrew = crews.find((c) => c && c.id === crewId);
  if (
    !targetCrew ||
    (targetCrew.assignedBuildingId !== null && targetCrew.assignedBuildingId !== undefined)
  ) {
    return { ...state, crews: crews.map((c) => ({ ...c })), completedBuildings };
  }

  const prevMaintenanceId = record.maintenanceCrewId || null;
  const nextCrews = crews.map((c) => {
    if (!c) return c;
    if (prevMaintenanceId && c.id === prevMaintenanceId) {
      return { ...c, assignedBuildingId: null };
    }
    if (c.id === crewId) {
      return { ...c, assignedBuildingId: `maintenance:${building.id}` };
    }
    return { ...c };
  });

  completedBuildings[building.id] = {
    ...record,
    maintenanceCrewId: crewId,
    isGoldFrame: true,
  };

  return {
    ...state,
    crews: nextCrews,
    completedBuildings,
    updatedAt: Date.now(),
  };
}

/**
 * Uvoľní údržbovú čatu (`maintenanceCrewId`) z dokončenej stavby späť medzi voľné čaty.
 */
export function unassignMaintenanceCrewFromBuilding(state = {}, buildingId) {
  const building = getBuildingById(buildingId);
  const crews = Array.isArray(state?.crews) ? state.crews : [];
  const completedBuildings =
    state?.completedBuildings && typeof state.completedBuildings === 'object'
      ? { ...state.completedBuildings }
      : {};
  const record = building ? completedBuildings[building.id] : null;
  if (!building || !record || !record.maintenanceCrewId) {
    return { ...state, crews: crews.map((c) => ({ ...c })), completedBuildings };
  }

  const prevId = record.maintenanceCrewId;
  const nextCrews = crews.map((c) =>
    c && c.id === prevId ? { ...c, assignedBuildingId: null } : { ...c }
  );

  completedBuildings[building.id] = {
    ...record,
    maintenanceCrewId: null,
    isGoldFrame: false,
  };

  return {
    ...state,
    crews: nextCrews,
    completedBuildings,
    updatedAt: Date.now(),
  };
}
