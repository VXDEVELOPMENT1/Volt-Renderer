import { IMessageDataWrapper, IMessageParser } from '@volt/api';

export interface ICinematicWiredOperation
{
    readonly code: number;
    readonly params: readonly number[];
    readonly text: string;
}

/** The operation code that carries a text after its params (cinematic speech). */
export const CINEMATIC_SPEECH_OPERATION = 80;

export class CinematicWiredParser implements IMessageParser
{
    private _roomId: number;
    private _operations: ICinematicWiredOperation[];

    public flush(): boolean
    {
        this._roomId = 0;
        this._operations = [];

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._roomId = wrapper.readInt();

        const count = wrapper.readInt();

        if(count < 0) return false;

        for(let i = 0; i < count; i++)
        {
            const code = wrapper.readInt();
            const paramCount = wrapper.readInt();

            if(paramCount < 0) return false;

            const params: number[] = [];

            for(let j = 0; j < paramCount; j++) params.push(wrapper.readInt());

            const text = (code === CINEMATIC_SPEECH_OPERATION) ? wrapper.readString() : '';

            this._operations.push({ code, params, text });
        }

        return true;
    }

    public get roomId(): number
    {
        return this._roomId;
    }

    public get operations(): ICinematicWiredOperation[]
    {
        return this._operations;
    }
}
