// Everything the account and matchmaking code needs to know about the game data, behind one small
// adapter over shared/data so that tests can run with a stub.

export function makeCatalog(data) {
  const { CHAR_IDS, CHARACTERS, ACHIEVEMENTS, ACHIEVEMENT_BY_ID } = data;
  return {
    charIds: CHAR_IDS,
    achievements: ACHIEVEMENTS.filter((a) => CHAR_IDS.includes(a.char)), // (not those of a character nobody can pick yet)
    charName: (id) => CHARACTERS[id].name,
    masteryName: (id) => CHARACTERS[id].mastery?.name || 'Mastery',
    achievementName: (id) => ACHIEVEMENT_BY_ID[id]?.name || id,
    newLifetime: data.newLifetime,
    mergeLifetime: data.mergeLifetime,
    completedAchievements: data.completedAchievements,
    achievementProgress: data.achievementProgress,

    // An empty loadout means "the defaults". Anything unknown or locked is refused, not replaced, so
    // that a player never enters a match with something other than what the menu showed.
    checkLoadout(charId, loadout, owned) {
      if (!CHAR_IDS.includes(charId)) return { error: 'Unknown character.' };
      const slots = CHARACTERS[charId].abilities;
      if (!loadout.length) return { loadout: slots.map((s) => s[0].id) };
      if (loadout.length !== slots.length) return { error: 'A loadout needs one ability per slot.' };
      for (let i = 0; i < slots.length; i++) {
        const a = slots[i].find((x) => x.id === loadout[i]);
        if (!a) return { error: `That ability does not fit slot ${i + 1}.` };
        if (a.unlock && !owned.includes(a.unlock)) return { error: `${a.name} is still locked.` };
      }
      return { loadout: [...loadout] };
    },

    randomLoadout: (charId) =>
      CHARACTERS[charId].abilities.map((slot) => slot[Math.floor(Math.random() * slot.length)].id),
  };
}

export async function loadCatalog() {
  return makeCatalog(await import('../shared/data/index.js'));
}
