export type UnitMemberNameParts = {
  gameCharacterId: number;
  firstName: string | null;
  givenName: string | null;
  firstNameEnglish: string | null;
  givenNameEnglish: string | null;
};

export const formatUnitMemberName = (member: UnitMemberNameParts): string =>
  [member.firstName, member.givenName].filter(Boolean).join(" ") ||
  [member.firstNameEnglish, member.givenNameEnglish].filter(Boolean).join(" ") ||
  `#${member.gameCharacterId}`;

/** The Virtual Singers (game characters 21–26) support every other unit. */
const isVirtualSinger = (gameCharacterId: number): boolean =>
  gameCharacterId >= 21 && gameCharacterId <= 26;

/**
 * Split a unit roster into its own members and the Virtual Singers who support it. The
 * Virtual Singer unit (`piapro`) has no support members: its Virtual Singers are its members.
 */
export const splitUnitMembers = <Member extends { gameCharacterId: number }>(
  unit: string,
  members: readonly Member[]
): { main: Member[]; support: Member[] } =>
  unit === "piapro"
    ? { main: [...members], support: [] }
    : {
        main: members.filter((member) => !isVirtualSinger(member.gameCharacterId)),
        support: members.filter((member) => isVirtualSinger(member.gameCharacterId))
      };
