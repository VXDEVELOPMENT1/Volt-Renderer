import { IMessageDataWrapper, IMessageParser } from '@volt/api';

export interface IWiredClickUserMenuItem
{
    id: number;
    text: string;
    enabled: boolean;
}

export class WiredClickUserResponseParser implements IMessageParser
{
    private _index: number;
    private _openMenu: boolean;
    private _menu: IWiredClickUserMenuItem[];

    public flush(): boolean
    {
        this._index = 0;
        this._openMenu = false;
        this._menu = [];

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._index = wrapper.readInt();
        this._openMenu = wrapper.readBoolean();

        let count = wrapper.readInt();

        while(count-- > 0)
        {
            const id = wrapper.readInt();
            const text = wrapper.readString();
            const enabled = wrapper.readBoolean();

            this._menu.push({ id, text, enabled });
        }

        return true;
    }

    public get index(): number
    {
        return this._index;
    }

    public get openMenu(): boolean
    {
        return this._openMenu;
    }

    public get menu(): IWiredClickUserMenuItem[]
    {
        return this._menu;
    }
}
