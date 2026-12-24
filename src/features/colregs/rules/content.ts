import type { PresetId } from '@/domain/colregs/encounter'
import type { VesselType } from '@/domain/colregs/vessels'

/**
 * The rule cards: what each Rule of the COLREGs asks, in the app's own words. None of this is the text of the
 * Convention; on board, the official text decides. English only, like the question bank.
 *
 * Checked against: docs/colregs.md lists the points that still need a look in the official text.
 */
export const RULE_PARTS = ['A', 'B1', 'B2', 'B3', 'C', 'D', 'E', 'F', 'annex'] as const
export type RulePart = (typeof RULE_PARTS)[number]

export type RuleTool = { to: 'lights'; type: VesselType } | { to: 'encounter'; preset: PresetId } | { to: 'fog' } | { to: 'sounds' }

export interface RuleCard {
  /** "1" to "38", "39-41", and the Annexes "I" to "IV". */
  id: string
  part: RulePart
  title: string
  /** What the Rule asks, in plain words. */
  summary: readonly string[]
  /** What to remember for the exam and for the watch. */
  keys: readonly string[]
  tool?: RuleTool
}

export const RULES: readonly RuleCard[] = [
  {
    id: '1',
    part: 'A',
    title: 'Application',
    summary: [
      'The Rules apply to every vessel on the high seas and on all waters joined to them where sea-going ships can sail.',
      'A harbour, a river or a lake may have its own rules. They should stay as close to the international ones as they can. Traffic separation schemes come from the IMO, and governments may add signals for warships, convoys and fishing fleets.',
    ],
    keys: ['The high seas and all connected waters open to sea-going ships', 'Where a port or river has special rules, know them before you arrive', 'Added signals must not look or sound like those in the Rules', 'A ship of unusual build carries her lights as near to the Rules as she can'],
  },
  {
    id: '2',
    part: 'A',
    title: 'Responsibility',
    summary: [
      'The Rules never excuse the owner, the master or the crew from the results of neglect. That covers neglect of the Rules, and also of the ordinary care any seafarer takes.',
      'When you apply them, allow for every danger and for special circumstances, such as what your ship and the other one can and cannot do. To get out of immediate danger you may have to depart from the Rules.',
    ],
    keys: ['Following the letter of a Rule is not a defence for poor seamanship', 'Depart from a Rule only to avoid immediate danger', 'Think of shallow water, other traffic, a third ship, a slow engine'],
  },
  {
    id: '3',
    part: 'A',
    title: 'General definitions',
    summary: [
      'The words used in the Rules have fixed meanings. A sailing vessel with her engine running for propulsion is a power-driven vessel. A vessel is fishing only when her gear makes her hard to manoeuvre, so trolling lines do not count.',
      'Not under command means that something exceptional has happened to the ship. Restricted in her ability to manoeuvre means that her work holds her back. Constrained by her draught means that a power-driven vessel can hardly leave her course, because of the depth and width of water she has.',
    ],
    keys: ['Under way: not at anchor, not made fast to the shore, not aground. She may be stopped', 'Making way: moving through the water', 'In sight: each can be seen by eye from the other, not only on radar', 'Restricted visibility: fog, mist, falling snow, heavy rain, sandstorms and the like'],
    tool: { to: 'lights', type: 'power' },
  },
  {
    id: '4',
    part: 'B1',
    title: 'Application of Section I',
    summary: ['Part B has three sections. Rules 4 to 10, the first section, apply in any visibility: on a clear day, at night and in fog.'],
    keys: ['Rules 4 to 10: any visibility', 'Rules 11 to 18: only when the ships see each other', 'Rule 19: in or near restricted visibility, when they do not see each other'],
  },
  {
    id: '5',
    part: 'B1',
    title: 'Look-out',
    summary: [
      'Every vessel keeps a proper look-out at all times, by sight and by hearing, and with every other means that suits the conditions: radar, AIS, VHF, binoculars.',
      'The aim is a full picture of the situation and of the risk of collision, in time to act on it.',
    ],
    keys: ['At all times, at anchor too', 'Eyes and ears first; electronics support them', 'Use every available means that fits', 'Radar on in clear weather keeps you in practice and shows changes of bearing early'],
  },
  {
    id: '6',
    part: 'B1',
    title: 'Safe speed',
    summary: [
      'Every vessel goes at a safe speed at all times: slow enough to act properly and to stop within a distance that suits the conditions.',
      'What is safe depends on the visibility, the traffic, how your ship stops and turns, lights ashore at night, wind, sea and current, dangers nearby, and your draught against the depth of water. With radar, think of its limits too: the range scale in use, clutter, small targets it may miss, and how many ships it shows.',
    ],
    keys: ['At all times, not only in fog', 'No number is given: you must be able to stop in time', 'Radar does not make a high speed safe', 'Visibility comes first on the list'],
  },
  {
    id: '7',
    part: 'B1',
    title: 'Risk of collision',
    summary: [
      'Use every available means to find out whether there is a risk of collision. If you are in doubt, there is one.',
      'Take compass bearings of a ship that comes closer. If they do not change noticeably, there is a risk. There may be one even when they do change, close to a very large ship or a tow, or at short range. If radar is fitted and works, use it well: scan at long range, and plot what you find.',
    ],
    keys: ['Steady bearing and closing range: risk of collision', 'In doubt: assume the risk exists', 'Do not guess from scanty information, above all scanty radar information', 'A large ship or a tow: the bearing of one end can change while the other end still hits you'],
    tool: { to: 'encounter', preset: 'crossingStarboard' },
  },
  {
    id: '8',
    part: 'B1',
    title: 'Action to avoid collision',
    summary: [
      'Act early, clearly and as a good seafarer would. A change of course or speed must be large enough for the other ship to notice at once, by eye or on radar. A row of small changes does not do that.',
      'With enough sea room, a large change of course alone may be the best action, if you make it early and it does not bring you close to another ship. The result must be a safe passing distance. Check until the other ship is past and clear. If you need more time to think, slow down, stop or go astern.',
    ],
    keys: ['Early, large, and easy to see', 'Pass at a safe distance, and check that it works', 'More time needed: take the way off', 'If you must not impede another ship, leave her room early. If a risk of collision still comes up, both of you follow the Rules'],
    tool: { to: 'encounter', preset: 'crossingStarboard' },
  },
  {
    id: '9',
    part: 'B1',
    title: 'Narrow channels',
    summary: [
      'Keep as near to the outer limit on your starboard side as is safe. Vessels under 20 m, sailing vessels and vessels fishing do not hinder those that need the channel. Do not cross if that hinders a ship that can only sail inside it.',
      'If you can overtake only when the ship ahead makes room, ask with the whistle and wait for her answer. Near a bend where you cannot see, go with special care and sound one prolonged blast. Avoid anchoring in the channel.',
    ],
    keys: ['Keep to the starboard side', 'Under 20 m or sailing: do not impede a ship that can navigate safely only in the channel', 'Fishing: do not impede any vessel in the channel', 'Overtaking still means you keep clear (Rule 13)'],
    tool: { to: 'sounds' },
  },
  {
    id: '10',
    part: 'B1',
    title: 'Traffic separation schemes',
    summary: [
      'Use the right lane, go in its general direction, and keep off the separation line or zone. Join and leave at the ends. If you do it from the side, use as small an angle as you can.',
      'Avoid crossing. If you must, steer a heading as near as you can to a right angle to the traffic, and do not correct it for the current. Leave the inshore zone to those allowed to use it: vessels under 20 m, sailing vessels, vessels fishing, and ships bound for a port, a pilot station or an installation there, or escaping immediate danger.',
    ],
    keys: ['Cross on a heading at right angles, not a track at right angles', 'The scheme gives no right of way: all other Rules still apply', 'Under 20 m and sailing vessels do not impede a power-driven vessel in a lane; vessels fishing do not impede anyone in a lane', 'Ships working on the scheme or on cables may depart from the Rule as far as they need to'],
  },
  {
    id: '11',
    part: 'B2',
    title: 'Application of Section II',
    summary: ['Rules 11 to 18 apply only when the ships are in sight of one another. A ship you know only from radar is not in sight, however clear the picture is.'],
    keys: ['In sight means seen by eye', 'Give-way and stand-on ships exist only in this section', 'In thick weather Rule 19 applies until you see each other'],
  },
  {
    id: '12',
    part: 'B2',
    title: 'Sailing vessels',
    summary: [
      'Two sailing vessels, with a risk of collision. With the wind on different sides, the one that has it on her port side keeps clear. With the wind on the same side, the one to windward keeps clear.',
      'If you have the wind on your port side, see a sailing vessel to windward, and cannot tell on which side she has it, you keep clear. The windward side is the side opposite the mainsail.',
    ],
    keys: ['Different sides: port tack keeps clear', 'Same side: windward keeps clear', 'On port tack and unsure: keep clear', 'Overtaking comes first: a sailing vessel that overtakes keeps clear'],
    tool: { to: 'lights', type: 'sail' },
  },
  {
    id: '13',
    part: 'B2',
    title: 'Overtaking',
    summary: [
      'Any vessel that overtakes another keeps clear of her, whatever kind of vessel either of them is. You overtake when you come up from more than 22.5° abaft her beam. At night that is where you see only her sternlight.',
      'If you are in doubt, treat it as overtaking. A later change of bearing does not turn it into a crossing: you keep clear until you are well past.',
    ],
    keys: ['More than 22.5° abaft the beam', 'After dark, her sternlight only and no sidelight', 'Overtaking beats every other rank, sail over power as well', 'Your duty ends only when you are past and clear'],
    tool: { to: 'encounter', preset: 'overtaking' },
  },
  {
    id: '14',
    part: 'B2',
    title: 'Head-on situation',
    summary: [
      'Two power-driven vessels meet on opposite or nearly opposite courses, with a risk of collision. Both turn to starboard, so that they pass port side to port side.',
      'You are in this situation when you see the other ship ahead or nearly ahead: at night with her masthead lights in line or nearly so, or with both sidelights. If you are in doubt, treat it as head-on.',
    ],
    keys: ['Both ships act: neither is a stand-on vessel', 'Turn to starboard, sound one short blast', 'Both sidelights in view, or masthead lights nearly in line', 'Only for power-driven vessels in sight of one another'],
    tool: { to: 'encounter', preset: 'headOn' },
  },
  {
    id: '15',
    part: 'B2',
    title: 'Crossing situation',
    summary: ['Two power-driven vessels cross with a risk of collision. The one that has the other on her own starboard side keeps clear, and avoids passing ahead of her if the case allows it.'],
    keys: ['She is on your starboard side: you give way', 'At night you see her red sidelight: you give way', 'Go round her stern, or slow down', 'Do not cross ahead of her'],
    tool: { to: 'encounter', preset: 'crossingStarboard' },
  },
  {
    id: '16',
    part: 'B2',
    title: 'Action by the give-way vessel',
    summary: ['The vessel that has to keep clear acts early, and makes a large change, so that she stays well away from the other.'],
    keys: ['Early and substantial', 'A large turn, a large change of speed, or both', 'Then watch until the other ship is past and clear'],
    tool: { to: 'encounter', preset: 'crossingStarboard' },
  },
  {
    id: '17',
    part: 'B2',
    title: 'Action by the stand-on vessel',
    summary: [
      'When one of two ships has to keep clear, the other keeps her course and speed. She may act herself as soon as it is clear that the give-way ship is not doing what she should. She must act once the ships are so close that the other can no longer avoid a collision alone.',
      'A power-driven vessel that acts early in a crossing does not turn to port for a ship on her own port side, if the case allows it. All this does not free the give-way ship from her duty.',
    ],
    keys: ['First: keep course and speed', 'Then: you may act', 'At last: you must act', 'Five short blasts when you doubt that she does enough', 'No turn to port for a ship on your port side'],
    tool: { to: 'encounter', preset: 'crossingPort' },
  },
  {
    id: '18',
    part: 'B2',
    title: 'Responsibilities between vessels',
    summary: [
      'Between vessels of different kinds, the one that can manoeuvre more easily keeps clear. The ladder below shows the order. Narrow channels, separation schemes and overtaking (Rules 9, 10 and 13) come first.',
      'Any vessel, except one not under command or restricted in her ability to manoeuvre, avoids getting in the way of a ship constrained by her draught that shows her signal. A seaplane on the water keeps well clear of everybody, and so does a wing-in-ground craft that takes off, lands or flies near the surface.',
    ],
    keys: ['Power gives way to sail, sail to fishing', 'All of them give way to vessels not under command or restricted in their ability to manoeuvre', 'A vessel fishing keeps clear as far as she can', 'Overtaking comes first: then the rank does not count'],
    tool: { to: 'lights', type: 'ram' },
  },
  {
    id: '19',
    part: 'B3',
    title: 'Conduct in restricted visibility',
    summary: [
      'This Rule is for ships that do not see one another, in or near fog, rain or anything else that hides them. Go at a safe speed for the visibility, with engines ready to manoeuvre at once.',
      'When radar alone shows a ship that will come too close, act in good time. If you change course, avoid a turn to port for a ship forward of your beam, unless you overtake her, and avoid a turn towards a ship abeam or abaft the beam. If you hear a fog signal that seems to come from ahead, or cannot avoid coming close to a ship ahead, slow to the least speed that still steers, or stop.',
    ],
    keys: ['There is no stand-on vessel in fog', 'Forward of the beam: not to port', 'Abeam or abaft the beam: not towards her', 'Manoeuvring signals (Rule 34) are only for ships in sight. In fog, sound the signals of Rule 35'],
    tool: { to: 'fog' },
  },
  {
    id: '20',
    part: 'C',
    title: 'Application of lights and shapes',
    summary: [
      'Lights are shown from sunset to sunrise, in all weathers. They are also shown by day in restricted visibility, and may be shown at any other time when needed. Shapes are shown by day.',
      'During those hours no other light may be shown that could be taken for one of the Rules, that weakens them, or that spoils the look-out.',
    ],
    keys: ['Lights: sunset to sunrise, and in poor visibility by day', 'Shapes: by day', 'Around dawn and dusk, both can be needed', 'Keep deck lights and bright windows from hiding your navigation lights'],
    tool: { to: 'lights', type: 'power' },
  },
  {
    id: '21',
    part: 'C',
    title: 'Definitions of the lights',
    summary: [
      'Each light shines over a fixed part of the horizon. The masthead light covers 225°, from ahead to 22.5° abaft the beam on each side. A sidelight covers 112.5° on its own side, green to starboard and red to port. The sternlight covers the remaining 135°.',
      'A towing light is yellow and has the arc of a sternlight. An all-round light covers 360°. A flashing light gives 120 flashes a minute or more.',
    ],
    keys: ['225° + 135° = 360°: you see the masthead light or the sternlight', '112.5° + 112.5° = 225°: the two sidelights cover the arc of the masthead light', 'The change is at 22.5° abaft the beam', 'Under 20 m: both sidelights may share one lantern on the centreline'],
    tool: { to: 'lights', type: 'power' },
  },
  {
    id: '22',
    part: 'C',
    title: 'Visibility of the lights',
    summary: ['The lights must be strong enough to be seen at a least distance, and that distance grows with the length of the ship. A barge or an object under tow that lies low and hardly shows has its own white light, seen at 3 miles.'],
    keys: ['50 m or longer: masthead light 6 miles, all others 3', '12 to 50 m: masthead light 5 miles, or 3 under 20 m; all others 2', 'Under 12 m: masthead light 2 miles, sidelight 1, all others 2'],
  },
  {
    id: '23',
    part: 'C',
    title: 'Power-driven vessels under way',
    summary: [
      'A power-driven vessel shows a masthead light forward, a second one further aft and higher, sidelights and a sternlight. Under 50 m the second masthead light is not required.',
      'Under 12 m she may show one all-round white light with her sidelights. Under 7 m, if she cannot go faster than 7 knots, one all-round white light is enough. An air-cushion vessel off the water adds a flashing yellow light, and a wing-in-ground craft in flight near the surface a flashing red one.',
    ],
    keys: ['Two masthead lights: 50 m or longer, perhaps shorter', 'The after one is the higher one, so the two show which way she is heading', 'The same lights whether she makes way or lies stopped', 'No shape by day'],
    tool: { to: 'lights', type: 'power' },
  },
  {
    id: '24',
    part: 'C',
    title: 'Towing and pushing',
    summary: [
      'A tug towing astern shows two masthead lights in a line instead of the one forward or aft. She shows three when the tow is longer than 200 m, measured from her stern to the end of the tow. A yellow towing light sits above her sternlight. By day, a tow longer than 200 m has a diamond on the tug and on the tow.',
      'A vessel that pushes ahead or tows alongside shows two masthead lights in a line, without the towing light. If she and the vessel ahead are joined into one rigid unit, they count as one power-driven vessel. The vessel towed shows sidelights and a sternlight.',
    ],
    keys: ['Tow over 200 m: three masthead lights, and a diamond by day', 'Yellow over white astern: a tug with something behind her', 'Pushing or alongside: no yellow light', 'Never pass between the tug and her tow'],
    tool: { to: 'lights', type: 'tow' },
  },
  {
    id: '25',
    part: 'C',
    title: 'Sailing vessels and vessels under oars',
    summary: [
      'A sailing vessel shows sidelights and a sternlight, and no masthead light. Under 20 m she may put all three in one lantern at the top of the mast. She may add red over green, all round, at the mast; not together with that one lantern.',
      'Under 7 m, or under oars, a vessel that cannot show these keeps a torch or a lit lantern ready, and shows it in time. A vessel under sail with her engine running shows the lights of a power-driven vessel, and by day a cone with its point down.',
    ],
    keys: ['A sidelight with no white light above it: a sailing vessel, or a vessel under tow', 'Red over green: sailing machine, as the old rhyme goes', 'Engine on: masthead light by night, cone point down by day'],
    tool: { to: 'lights', type: 'sail' },
  },
  {
    id: '26',
    part: 'C',
    title: 'Fishing vessels',
    summary: [
      'A vessel trawling shows green over white, all round. A vessel fishing in another way shows red over white. Making way, both add sidelights and a sternlight. By day both show two cones with their points together.',
      'A trawler of 50 m or longer also shows a masthead light, behind the green light and higher. A vessel fishing in another way, with gear out for more than 150 m, shows a white light towards it, and by day a cone with its point up.',
    ],
    keys: ['Green over white: trawling at night. Red over white: fishing boat in sight', 'Stopped: the sidelights and the sternlight go off', 'Only while she fishes. Else she shows the lights of a vessel of her length', 'Fleets that fish close together use the extra lights of Annex II'],
    tool: { to: 'lights', type: 'trawl' },
  },
  {
    id: '27',
    part: 'C',
    title: 'Not under command or restricted in her ability to manoeuvre',
    summary: [
      'Not under command: two red lights in a line, or two balls. Making way, she adds sidelights and a sternlight, but no masthead lights. Restricted in her ability to manoeuvre: red, white, red, or ball, diamond, ball. Making way, she adds masthead lights, sidelights and a sternlight.',
      'A dredger or a vessel with divers down shows on which side she can be passed: two red lights or balls on the blocked side, two green lights or diamonds on the clear side. A mine clearance vessel shows three green lights or three balls. Stay 1,000 m away from her.',
    ],
    keys: ['Red over red: the captain is dead, says the rhyme', 'Not under command has no masthead light, restricted has', 'Pass a dredger on the side of the two green lights or two diamonds', 'Small vessels under 12 m need not show these, except when divers work from them'],
    tool: { to: 'lights', type: 'ram' },
  },
  {
    id: '28',
    part: 'C',
    title: 'Vessels constrained by their draught',
    summary: ['On top of the lights of a power-driven vessel, she may show three red all-round lights in a line, or a cylinder by day.'],
    keys: ['She may show it: it is not a duty', 'Only power-driven vessels', 'She still navigates with particular caution (Rule 18)'],
    tool: { to: 'lights', type: 'cbd' },
  },
  {
    id: '29',
    part: 'C',
    title: 'Pilot vessels',
    summary: ['A vessel on pilotage duty shows white over red at the masthead. Under way she adds sidelights and a sternlight, at anchor the anchor light or shape. When she is off duty she shows the lights of a vessel of her length.'],
    keys: ['White over red: pilot ahead', 'No white masthead lights of a power-driven vessel while on duty', 'She may sound four short blasts in fog to show who she is'],
    tool: { to: 'lights', type: 'pilot' },
  },
  {
    id: '30',
    part: 'C',
    title: 'Vessels at anchor and aground',
    summary: [
      'At anchor: an all-round white light forward and a lower one aft. Under 50 m, one light where it is best seen will do. By day one ball forward. At 100 m or longer she also lights up her decks.',
      'Aground: the lights for a vessel at anchor plus two red lights in a line, or three balls by day.',
    ],
    keys: ['At anchor the forward light is the higher one, the opposite of a ship under way', '100 m or longer: deck lights are a duty; under 100 m she may show them', 'Aground: anchor lights and red over red', 'Under 7 m, away from channels and anchorages: no lights or shapes needed at anchor'],
    tool: { to: 'lights', type: 'anchor' },
  },
  {
    id: '31',
    part: 'C',
    title: 'Seaplanes and wing-in-ground craft',
    summary: ['If such a craft cannot carry lights and shapes as the Rules describe them, she shows lights and shapes that come as close to them as possible, in character and in place.'],
    keys: ['As close as possible to the Rules', 'On the water a seaplane counts as a vessel', 'She keeps well clear of all other vessels (Rule 18)'],
  },
  {
    id: '32',
    part: 'D',
    title: 'Definitions of sound signals',
    summary: ['A whistle is any appliance that can make the blasts of the Rules and meets Annex III. A short blast lasts about 1 second. A prolonged blast lasts 4 to 6 seconds.'],
    keys: ['Short: about 1 second', 'Prolonged: 4 to 6 seconds', 'The Rules know no "long" blast'],
    tool: { to: 'sounds' },
  },
  {
    id: '33',
    part: 'D',
    title: 'Equipment for sound signals',
    summary: ['A vessel of 12 m or longer has a whistle, one of 20 m or longer a bell as well, and one of 100 m or longer also a gong. The gong must sound different from the bell. A smaller vessel needs some way to make an efficient sound signal.'],
    keys: ['12 m: whistle', '20 m: whistle and bell', '100 m: whistle, bell and gong', 'Bell and gong may be replaced by equipment that sounds the same, if they can still be rung by hand'],
    tool: { to: 'sounds' },
  },
  {
    id: '34',
    part: 'D',
    title: 'Manoeuvring and warning signals',
    summary: [
      'These are for ships in sight of one another. A power-driven vessel under way sounds one short blast when she turns to starboard, two when she turns to port, three when her engines go astern. She may add flashes of a white all-round light, one for each blast.',
      'If you do not understand what another ship is doing, or doubt that she does enough, sound at least five short, rapid blasts. In a narrow channel other signals ask to overtake and agree to it. Near a bend, one prolonged blast warns whoever is behind it.',
    ],
    keys: ['One: starboard. Two: port. Three: engines astern. Five or more: doubt', 'Three blasts do not mean that she moves astern', 'Each flash lasts about 1 second, and at least 10 seconds pass before the next signal', 'Not in fog, unless the ships see each other'],
    tool: { to: 'sounds' },
  },
  {
    id: '35',
    part: 'D',
    title: 'Sound signals in restricted visibility',
    summary: [
      'By day or night, in or near fog. Under way, signal at least every 2 minutes: one prolonged blast when a power-driven vessel makes way, two when she is stopped, one prolonged and two short for vessels that are less able to keep clear.',
      'At anchor, ring the bell for about 5 seconds at least every minute. At 100 m or longer, the gong follows from aft. A vessel aground gives three strokes before and after the bell.',
    ],
    keys: ['Under way: at least every 2 minutes. At anchor or aground: at least every minute', 'Prolonged, short, short: not under command, restricted, constrained, sailing, fishing, towing, pushing', 'The last vessel of a tow, with a crew: prolonged and three short', 'At anchor you may warn a ship that comes close: short, prolonged, short', 'Under 12 m: another efficient sound at least every 2 minutes will do'],
    tool: { to: 'sounds' },
  },
  {
    id: '36',
    part: 'D',
    title: 'Signals to attract attention',
    summary: ['Any vessel may use light or sound to attract attention, if it cannot be taken for a signal of the Rules. She may also point her searchlight at the danger, in a way that troubles nobody.'],
    keys: ['It must not look like any other signal, or like an aid to navigation', 'Do not blind the other bridge', 'Strobe lights and revolving lights are to be avoided'],
  },
  {
    id: '37',
    part: 'D',
    title: 'Distress signals',
    summary: ['A vessel in distress that needs help uses the signals of Annex IV, one or several together. To use them for anything else is forbidden, and so are signals that could be mistaken for them.'],
    keys: ['Only in distress', 'Signals can be combined', 'The full list is in Annex IV'],
  },
  {
    id: '38',
    part: 'E',
    title: 'Exemptions',
    summary: ['Ships whose keel was laid before the Rules came into force on 15 July 1977 got extra time, or a permanent exemption, for some details: the range, colour and place of their lights, and their sound equipment. Almost all of these periods ended long ago.'],
    keys: ['For ships that met the 1960 Rules', 'It covers technical details, never conduct', 'Hardly any ship at sea today needs it'],
  },
  {
    id: '39-41',
    part: 'F',
    title: 'Checking that countries comply',
    summary: ['Added in force from 1 January 2016. Each country that has joined the Convention is audited by the IMO, to check that it puts the Rules into effect. These Rules are for governments. They change nothing on the bridge.'],
    keys: ['Rule 39: definitions. Rule 40: application. Rule 41: checking', 'Audits of countries, not of ships', 'Every party to the Convention is audited from time to time'],
  },
  {
    id: 'I',
    part: 'annex',
    title: 'Where lights and shapes go',
    summary: [
      'On a power-driven vessel of 20 m or longer, the forward masthead light is at least 6 m above the hull. If she is broader than 6 m, it is at least as high as she is broad, but it need not be higher than 12 m. The after light is at least 4.5 m higher. The two are at least half her length apart, though never more than 100 m, and the forward one is within a quarter of her length from the stem.',
      'Lights in a line are at least 2 m apart, or 1 m on vessels under 20 m. Shapes are black. A ball is at least 0.6 m across, and shapes in a line are at least 1.5 m apart.',
    ],
    keys: ['After masthead light at least 4.5 m higher', 'Lights in a line at least 2 m apart, 1 m under 20 m', 'Ball at least 0.6 m across, shapes at least 1.5 m apart', 'Small vessels may use smaller shapes'],
    tool: { to: 'lights', type: 'power' },
  },
  {
    id: 'II',
    part: 'annex',
    title: 'Extra signals for vessels fishing close together',
    summary: [
      'Near other fishing vessels, a trawler of 20 m or longer shows two more lights in a line: two white when she shoots her net, white over red when she hauls it, two red when it is fast on something below. In pair trawling each points a searchlight forward and towards the other. Smaller trawlers may do the same.',
      'A purse seiner hampered by her gear may show two yellow lights in a line that flash in turn, every second.',
    ],
    keys: ['White over white: shooting. White over red: hauling. Red over red: net fast', 'Yellow lights that flash in turn: purse seiner', 'They hang lower than the lights of Rule 26, and are seen at 1 mile at least, all round'],
    tool: { to: 'lights', type: 'trawl' },
  },
  {
    id: 'III',
    part: 'annex',
    title: 'Sound equipment in detail',
    summary: [
      'The longer the ship, the deeper and louder her whistle: 70 to 200 Hz at 200 m or longer, 130 to 350 Hz from 75 to 200 m, 250 to 700 Hz under 75 m.',
      'The usual range to hear it is 2 miles at 200 m or longer, 1.5 miles from 75 to 200 m, 1 mile from 20 to 75 m, and half a mile under 20 m. Wind and the noise of your own ship can make it far less.',
    ],
    keys: ['A deep whistle: a large ship', 'Never trust the distance or the direction of a sound in fog', 'The bell is at least 300 mm across at the mouth'],
    tool: { to: 'sounds' },
  },
  {
    id: 'IV',
    part: 'annex',
    title: 'Distress signals',
    summary: ['These signals, used one by one or together, mean that a vessel is in distress and needs help. Learn them all: you may be the one who sees them.'],
    keys: ['Red stars, red flares, orange smoke', 'SOS, Mayday, and distress alerts by DSC or satellite', 'EPIRB and radar transponder', 'Never for any other purpose'],
  },
]

export const RULE_BY_ID: ReadonlyMap<string, RuleCard> = new Map(RULES.map((r) => [r.id, r]))

/** The card for a Rule number: 40 is on the card "39-41". */
export function ruleFor(id: string | undefined): RuleCard | null {
  if (!id) return null
  return RULE_BY_ID.get(id) ?? (['39', '40', '41'].includes(id) ? RULE_BY_ID.get('39-41')! : null)
}
