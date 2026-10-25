// KINETIC's achievements and stats (docs/STEAM.md). A DRAFT: names, wording, goals and the list itself are open
// until launch day, when every entry here is typed into Steamworks > Stats & Achievements:
//   achievement  API name = id, display name = name, description = desc, hidden, and (for `stat` entries) the
//                progress stat with min 0 / max = goal, so Steam shows a progress bar
//   stat         API name = id, type INT, "increment only", default 0
// Achievements.js unlocks them (stat goals here, the rule-based ones in its listeners) and keeps the stats.

/** Arenas for TOURIST (the training map does not count), in maps_played bit order. Append only: bits are saved. */
export const ARENAS = ['foundry', 'skyline', 'ruins', 'stratos', 'aerie', 'spillway'];

/** Modes with a win achievement, in modes_won bit order. Append only. */
export const WIN_MODES = ['ffa', 'tdm', 'escalation', 'koth'];

/** INT stats. `mask` stats hold one bit per weapon / arena / mode (WEAPON_IDS, ARENAS, WIN_MODES order). */
export const STATS = [
  { id: 'kills', name: 'Kills' },
  { id: 'deaths', name: 'Deaths' },
  { id: 'headshots', name: 'Headshot kills' },
  { id: 'air_kills', name: 'Airborne kills' },
  { id: 'blade_kills', name: 'Ion Blade kills' },
  { id: 'matches', name: 'Matches finished' },
  { id: 'wins', name: 'Matches won' },
  { id: 'online_matches', name: 'Online matches finished' },
  { id: 'online_wins', name: 'Online matches won' },
  { id: 'weapon_kills_mask', name: 'Weapons with a kill', mask: true },
  { id: 'maps_played_mask', name: 'Arenas finished', mask: true },
  { id: 'modes_won_mask', name: 'Modes won', mask: true },
];

/** Redline: the speedometer's full bar (ui/HUD.js scales it to 26 m/s = 94 km/h). */
export const REDLINE_SPEED = 26;
/** Long Shot distance (m). */
export const LONG_SHOT_M = 60;

export const ACHIEVEMENTS = [
  // combat
  { id: 'FIRST_BLOOD', name: 'First Blood', desc: 'Score the first kill of a match.' },
  { id: 'KILLS_100', name: 'Centurion', desc: 'Get 100 kills.', stat: 'kills', goal: 100 },
  { id: 'KILLS_1000', name: 'Kinetic Energy', desc: 'Get 1,000 kills.', stat: 'kills', goal: 1000 },
  { id: 'HEADSHOTS_100', name: 'Headhunter', desc: 'Get 100 headshot kills.', stat: 'headshots', goal: 100 },
  { id: 'MULTI_KILL', name: 'Multi Kill', desc: 'Get 3 kills in quick succession.' },
  { id: 'KILLING_SPREE', name: 'Killing Spree', desc: 'Get 5 kills without dying.' },
  { id: 'UNSTOPPABLE', name: 'Unstoppable', desc: 'Get 12 kills without dying.' },
  { id: 'LONG_SHOT', name: 'Long Shot', desc: `Get a headshot kill from ${LONG_SHOT_M} m or more.` },
  // weapons
  { id: 'FULL_ARSENAL', name: 'Full Arsenal', desc: 'Get a kill with every weapon.' },
  { id: 'BLADE_RUNNER', name: 'Blade Runner', desc: 'Get 25 kills with the Ion Blade.', stat: 'blade_kills', goal: 25 },
  // movement
  { id: 'DEATH_FROM_ABOVE', name: 'Death From Above', desc: 'Get 50 kills while airborne.', stat: 'air_kills', goal: 50 },
  { id: 'REEL_THEM_IN', name: 'Reel Them In', desc: 'Get a kill while swinging on the grapple.' },
  { id: 'REDLINE', name: 'Redline', desc: `Reach ${Math.round(REDLINE_SPEED * 3.6)} km/h.` },
  // modes
  { id: 'WIN_FFA', name: 'Last One Standing', desc: 'Win a Free-for-All match.' },
  { id: 'WIN_TDM', name: 'Teamwork', desc: 'Win a Team Deathmatch.' },
  { id: 'WIN_ESCALATION', name: 'Escalated', desc: 'Win an Escalation match.' },
  { id: 'WIN_KOTH', name: 'King of the Hill', desc: 'Win a King of the Hill match.' },
  { id: 'FLAWLESS', name: 'Flawless', desc: 'Win a match with at least 10 kills and no deaths.', hidden: true },
  { id: 'INSANE', name: 'Insane', desc: 'Win a Free-for-All against 3 or more Insane bots.' },
  { id: 'TOURIST', name: 'Tourist', desc: 'Finish a match on every arena.' },
  // online
  { id: 'ONLINE_WIN', name: 'Proven', desc: 'Win an online match.' },
  { id: 'ONLINE_25', name: 'Regular', desc: 'Finish 25 online matches.', stat: 'online_matches', goal: 25 },
  { id: 'OPEN_HOUSE', name: 'Open House', desc: 'Host an online match with 3 or more other players.' },
];
