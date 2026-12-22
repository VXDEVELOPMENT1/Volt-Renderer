import { IMessageComposer } from '@volt/api';

export class CinematicCameraSkipComposer implements IMessageComposer<[]>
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
