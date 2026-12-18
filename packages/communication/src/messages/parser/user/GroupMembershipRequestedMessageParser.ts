import { IMessageDataWrapper, IMessageParser } from '@volt/api';
import { GroupMemberParser } from '../group/utils';

export class GroupMembershipRequestedMessageParser implements IMessageParser
{
    private _groupId: number;
    private _requester: GroupMemberParser;

    public flush(): boolean
    {
        this._groupId = -1;
        this._requester = null;

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._groupId = wrapper.readInt();
        this._requester = new GroupMemberParser(wrapper);

        return true;
    }

    public get groupId(): number
    {
        return this._groupId;
    }

    public get requester(): GroupMemberParser
    {
        return this._requester;
    }
}
