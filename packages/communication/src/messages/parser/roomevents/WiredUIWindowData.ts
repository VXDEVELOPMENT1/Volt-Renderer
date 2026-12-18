import { IMessageDataWrapper } from '@volt/api';
import { Short } from '../../../codec/Short';
import { readWiredCount } from './WiredEditorData';

/** The window type of a Wired UI furni. Type 4 does not exist. */
export const WiredUIWindowType = {
    NOTIFICATION: 0,
    WARNING: 1,
    CONFIRMATION: 2,
    KEYBOARD: 3,
    CUTSCENE: 5
} as const;

export interface IWiredUICutsceneOption
{
    id: string;
    text: string;
}

/** An empty text means the client shows its default text for that window type. */
export type WiredUIWindowContent =
    | { type: typeof WiredUIWindowType.NOTIFICATION; body: string; primary: string }
    | { type: typeof WiredUIWindowType.WARNING; body: string; primary: string; secondary: string | null }
    | { type: typeof WiredUIWindowType.CONFIRMATION; body: string; primary: string; secondary: string }
    | { type: typeof WiredUIWindowType.KEYBOARD; keyCodes: number[]; bindWasd: boolean; repeat: boolean }
    | { type: typeof WiredUIWindowType.CUTSCENE; windowId: string; options: IWiredUICutsceneOption[] };

/** One Wired UI window: the data block of In 56, In 1271 and Out 2196. */
export type WiredUIWindow = { furniId: number; group: string; title: string } & WiredUIWindowContent;

export function readWiredUIWindow(wrapper: IMessageDataWrapper): WiredUIWindow
{
    const furniId = wrapper.readInt();
    const type = wrapper.readShort();
    const group = wrapper.readString();
    const title = wrapper.readString();
    const base = { furniId, group, title };

    switch(type)
    {
        case WiredUIWindowType.NOTIFICATION:
            return { ...base, type, body: wrapper.readString(), primary: wrapper.readString() };
        case WiredUIWindowType.WARNING: {
            const body = wrapper.readString();
            const primary = wrapper.readString();
            const secondary = wrapper.readBoolean() ? wrapper.readString() : null;

            return { ...base, type, body, primary, secondary };
        }
        case WiredUIWindowType.CONFIRMATION:
            return { ...base, type, body: wrapper.readString(), primary: wrapper.readString(), secondary: wrapper.readString() };
        case WiredUIWindowType.KEYBOARD: {
            const keyCodes = Array.from({ length: readWiredCount(wrapper, 100) }, () => wrapper.readInt());

            return { ...base, type, keyCodes, bindWasd: wrapper.readBoolean(), repeat: wrapper.readBoolean() };
        }
        case WiredUIWindowType.CUTSCENE: {
            const windowId = wrapper.readString();
            const options = Array.from({ length: readWiredCount(wrapper, 100) }, () => ({ id: wrapper.readString(), text: wrapper.readString() }));

            return { ...base, type, windowId, options };
        }
        default: throw new Error(`Unsupported Wired UI window type ${ type }`);
    }
}

export function writeWiredUIWindow(window: WiredUIWindow): unknown[]
{
    const data: unknown[] = [ window.furniId, new Short(window.type), window.group, window.title ];

    switch(window.type)
    {
        case WiredUIWindowType.NOTIFICATION:
            data.push(window.body, window.primary);
            break;
        case WiredUIWindowType.WARNING:
            data.push(window.body, window.primary, window.secondary !== null);
            if(window.secondary !== null) data.push(window.secondary);
            break;
        case WiredUIWindowType.CONFIRMATION:
            data.push(window.body, window.primary, window.secondary);
            break;
        case WiredUIWindowType.KEYBOARD:
            data.push(window.keyCodes.length, ...window.keyCodes, window.bindWasd, window.repeat);
            break;
        case WiredUIWindowType.CUTSCENE:
            data.push(window.windowId, window.options.length);
            for(const option of window.options) data.push(option.id, option.text);
            break;
    }

    return data;
}
