import { IMessageComposer } from '@volt/api';

/** `reason`: 0 the user clicked Next, 1 the timeout was reached, 2 cancel (the speaker is gone). */
export class CompleteCinematicSpeechComposer implements IMessageComposer<ConstructorParameters<typeof CompleteCinematicSpeechComposer>>
{
    public static REASON_NEXT = 0;
    public static REASON_TIMEOUT = 1;
    public static REASON_CANCEL = 2;

    private _data: ConstructorParameters<typeof CompleteCinematicSpeechComposer>;

    constructor(roomId: number, speechId: number, reason: number)
    {
        this._data = [ roomId, speechId, reason ];
    }

    public getMessageArray()
    {
        return this._data;
    }

    public dispose(): void
    {
        return;
    }
}
