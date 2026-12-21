export class CompanionState
{
    public static POSTURE_STAND: number = 0;
    public static POSTURE_SIT: number = 1;
    public static POSTURE_LAY: number = 2;
    public static POSTURE_DANCE: number = 3;

    public assetKey: string = '';
    public ownerIndex: number = -1;
    public isOwn: boolean = false;
    public direction: number = 4;
    public moving: boolean = false;
    public posture: number = CompanionState.POSTURE_STAND;
    public hoverHeight: number = 1.5;
    public velocityX: number = 0;
    public velocityY: number = 0;
    public spawnStart: number = -1;
    public spawnAnimated: boolean = false;
    public despawnStart: number = -1;
    public despawnAnimated: boolean = false;
    public rewardStart: number = -1;
    public rewardAmount: number = 0;
    public rewardSerial: number = 0;
    public teleportAt: number = -1;
}
