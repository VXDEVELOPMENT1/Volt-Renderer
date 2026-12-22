import { RoomEngineEvent } from './RoomEngineEvent';

/** The Wired camera changed. Speech events carry the operation (code, params and text). */
export class RoomEngineCinematicEvent extends RoomEngineEvent
{
    public static STATE_CHANGED: string = 'RECE_STATE_CHANGED';
    public static LETTERBOX: string = 'RECE_LETTERBOX';
    public static SPEECH: string = 'RECE_SPEECH';
    public static SPEECH_CLOSE_ALL: string = 'RECE_SPEECH_CLOSE_ALL';

    private _code: number;
    private _params: number[];
    private _text: string;

    constructor(type: string, roomId: number, code: number = 0, params: number[] = [], text: string = '')
    {
        super(type, roomId);

        this._code = code;
        this._params = params;
        this._text = text;
    }

    public get code(): number
    {
        return this._code;
    }

    public get params(): number[]
    {
        return this._params;
    }

    public get text(): string
    {
        return this._text;
    }
}
