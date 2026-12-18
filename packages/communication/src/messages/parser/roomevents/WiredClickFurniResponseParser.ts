import { IMessageDataWrapper, IMessageParser } from '@volt/api';
import { IWiredContextMenuItem } from './WiredClickUserResponseParser';

export class WiredClickFurniResponseParser implements IMessageParser
{
    private _furniId: number;
    private _menu: IWiredContextMenuItem[];

    public flush(): boolean
    {
        this._furniId = 0;
        this._menu = [];

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._furniId = wrapper.readInt();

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

    /** A wall item id is negative. */
    public get furniId(): number
    {
        return this._furniId;
    }

    public get menu(): IWiredContextMenuItem[]
    {
        return this._menu;
    }
}
