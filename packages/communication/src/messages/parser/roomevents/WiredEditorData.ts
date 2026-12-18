import { IMessageDataWrapper } from '@volt/api';
import { UnreleasedHabboHeaders } from '../../UnreleasedHabboHeaders';
import { IWiredVariableData, parseWiredVariableData } from './WiredVariableData';

export function readWiredCount(wrapper: IMessageDataWrapper, maximum = 10000): number
{
    const count = wrapper.readInt();
    if(count < 0 || count > maximum) throw new Error('Invalid Wired count');
    return count;
}

export function readWiredInts(wrapper: IMessageDataWrapper, maximum = 10000): number[]
{
    return Array.from({ length: readWiredCount(wrapper, maximum) }, () => wrapper.readInt());
}

export function readWiredBoolean(wrapper: IMessageDataWrapper): boolean
{
    const value = wrapper.readByte();
    if(value !== 0 && value !== 1) throw new Error('Invalid Wired boolean');
    return value === 1;
}

export interface WiredInputSourcesConfiguration
{
    furniAllowed: number[][];
    usersAllowed: number[][];
    furniDefaults: number[];
    userDefaults: number[];
}

export type WiredEditorContext =
    | { type: 0; hash: number }
    | { type: 1 | 2; variable: IWiredVariableData; holders: { objectId: number; value: number }[] }
    | { type: 3; variable: IWiredVariableData; value: number }
    | { type: 4; shared: { roomId: number; roomName: string; variable: IWiredVariableData }[] }
    | { type: 5; variables: IWiredVariableData[] }
    | { type: 6; placeholders: { roomId: number; roomName: string; name: string }[] }
    | { type: 7; placeholderNames: string[]; capturerNames: string[] }
    | { type: 8; overlayInstanceId: number; physicalTileX: number; physicalTileY: number; totalCandidateCount: number; choices: IWiredLeaderboardChoice[] }
    | { type: 9; groups: { groupId: number; name: string }[] }
    | { type: 10; inputs: string[] }
    | { type: 11; options: { id: number; text: string; enabled: boolean }[] }
    | { type: 12; speechVisible: boolean }
    | { type: 13; values: number[] }
    | { type: typeof UnreleasedHabboHeaders.WIRED_EDITOR_CONTEXT_BUTTON_IDS; buttonIds: string[] };

/** `package_127.VariableLeaderboardChoice`. */
export interface IWiredLeaderboardChoice
{
    variableId: string;
    technicalName: string;
    persistent: boolean;
    hasValue: boolean;
    applicableLevelUpCount: number;
}

export function readWiredContexts(wrapper: IMessageDataWrapper): WiredEditorContext[]
{
    return Array.from({ length: readWiredCount(wrapper, 15) }, () =>
    {
        const type = wrapper.readInt();
        switch(type)
        {
            case 0: return { type, hash: wrapper.readInt() };
            case 1:
            case 2:
            {
                const variable = parseWiredVariableData(wrapper);
                const holders = Array.from({ length: readWiredCount(wrapper) }, () => ({ objectId: wrapper.readInt(), value: wrapper.readInt() }));
                return { type, variable, holders };
            }
            case 3: return { type, variable: parseWiredVariableData(wrapper), value: wrapper.readInt() };
            case 4:
            {
                const shared = Array.from({ length: readWiredCount(wrapper) }, () => ({ roomId: wrapper.readInt(), roomName: wrapper.readString(), variable: parseWiredVariableData(wrapper) }));
                return { type, shared };
            }
            case 5: return { type, variables: Array.from({ length: readWiredCount(wrapper) }, () => parseWiredVariableData(wrapper)) };
            case 6:
            {
                const placeholders = Array.from({ length: readWiredCount(wrapper) }, () => ({ roomId: wrapper.readInt(), roomName: wrapper.readString(), name: wrapper.readString() }));
                return { type, placeholders };
            }
            case 7:
            {
                // package_127.TextPlaceholders: placeholder names, then capturer names.
                const placeholderNames = Array.from({ length: readWiredCount(wrapper) }, () => wrapper.readString());
                const capturerNames = Array.from({ length: readWiredCount(wrapper) }, () => wrapper.readString());
                return { type, placeholderNames, capturerNames };
            }
            case 8:
            {
                // package_127.VariableLeaderboardContext.
                const overlayInstanceId = wrapper.readInt();
                const physicalTileX = wrapper.readInt();
                const physicalTileY = wrapper.readInt();
                const totalCandidateCount = wrapper.readInt();
                const choices = Array.from({ length: readWiredCount(wrapper) }, () => ({
                    variableId: wrapper.readString(),
                    technicalName: wrapper.readString(),
                    persistent: wrapper.readBoolean(),
                    hasValue: wrapper.readBoolean(),
                    applicableLevelUpCount: wrapper.readInt()
                }));
                return { type, overlayInstanceId, physicalTileX, physicalTileY, totalCandidateCount, choices };
            }
            case 9: return { type, groups: Array.from({ length: readWiredCount(wrapper) }, () => ({ groupId: wrapper.readInt(), name: wrapper.readString() })) };
            case 10: return { type, inputs: Array.from({ length: readWiredCount(wrapper) }, () => wrapper.readString()) };
            case 11: return { type, options: Array.from({ length: readWiredCount(wrapper) }, () => ({ id: wrapper.readInt(), text: wrapper.readString(), enabled: wrapper.readBoolean() })) };
            case 12: return { type, speechVisible: wrapper.readBoolean() };
            case 13: return { type, values: readWiredInts(wrapper) };
            case UnreleasedHabboHeaders.WIRED_EDITOR_CONTEXT_BUTTON_IDS:
                return { type, buttonIds: Array.from({ length: readWiredCount(wrapper) }, () => wrapper.readString()) };
            default: throw new Error('Unsupported Wired context');
        }
    });
}
