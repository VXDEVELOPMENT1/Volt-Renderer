import { IMessageDataWrapper, IMessageParser } from '@volt/api';

export class WiredEnvironmentParser implements IMessageParser
{
    private _requiresUserClickResponse: boolean;
    private _enabledAchievements: string[];
    private _listenedUIInputs: string[];
    private _hasCustomInputUI: boolean;

    public flush(): boolean
    {
        this._requiresUserClickResponse = false;
        this._enabledAchievements = [];
        this._listenedUIInputs = [];
        this._hasCustomInputUI = false;

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._requiresUserClickResponse = wrapper.readBoolean();
        this._enabledAchievements = [];

        if(wrapper.bytesAvailable)
        {
            const totalAchievements = wrapper.readInt();

            for(let i = 0; i < totalAchievements; i++) this._enabledAchievements.push(wrapper.readString());
        }

        this._listenedUIInputs = [];

        if(!wrapper.bytesAvailable) return true;

        const totalInputs = wrapper.readInt();

        for(let i = 0; i < totalInputs; i++) this._listenedUIInputs.push(wrapper.readString());

        this._hasCustomInputUI = (wrapper.bytesAvailable && wrapper.readBoolean());

        return true;
    }

    public get requiresUserClickResponse(): boolean
    {
        return this._requiresUserClickResponse;
    }

    public get enabledAchievements(): string[]
    {
        return this._enabledAchievements;
    }

    public get listenedUIInputs(): string[]
    {
        return this._listenedUIInputs;
    }

    public get hasCustomInputUI(): boolean
    {
        return this._hasCustomInputUI;
    }
}
