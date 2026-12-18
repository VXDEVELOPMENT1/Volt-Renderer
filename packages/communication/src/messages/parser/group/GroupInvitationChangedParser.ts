import { IMessageDataWrapper, IMessageParser } from '@volt/api';
import { GroupSummary } from './utils';

/** change: 0 added, 1 removed. An inviterId of 0 means Wired sent the invitation. */
export class GroupInvitationChangedParser implements IMessageParser
{
    private _change: number;
    private _invitationId: number;
    private _groupId: number;
    private _pendingCount: number;
    private _roomId: number;
    private _group: GroupSummary;
    private _inviterId: number;
    private _inviterName: string;

    public flush(): boolean
    {
        this._change = 0;
        this._invitationId = 0;
        this._groupId = 0;
        this._pendingCount = 0;
        this._roomId = 0;
        this._group = null;
        this._inviterId = 0;
        this._inviterName = '';

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._change = wrapper.readInt();
        this._invitationId = wrapper.readInt();
        this._groupId = wrapper.readInt();
        this._pendingCount = wrapper.readInt();

        if(this._change !== 0) return true;

        this._roomId = wrapper.readInt();
        this._group = new GroupSummary(wrapper);
        this._inviterId = wrapper.readInt();
        this._inviterName = wrapper.readString();

        return true;
    }

    public get change(): number
    {
        return this._change;
    }

    public get invitationId(): number
    {
        return this._invitationId;
    }

    public get groupId(): number
    {
        return this._groupId;
    }

    public get pendingCount(): number
    {
        return this._pendingCount;
    }

    public get roomId(): number
    {
        return this._roomId;
    }

    public get group(): GroupSummary
    {
        return this._group;
    }

    public get inviterId(): number
    {
        return this._inviterId;
    }

    public get inviterName(): string
    {
        return this._inviterName;
    }
}
