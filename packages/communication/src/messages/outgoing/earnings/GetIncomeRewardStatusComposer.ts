import { IMessageComposer } from '@volt/api';

export class GetIncomeRewardStatusComposer implements IMessageComposer<[]>
{
    public getMessageArray(): []
    {
        return [];
    }

    public dispose(): void
    {
        return;
    }
}
