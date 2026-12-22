import { AvatarGuideStatus, IConnection, IMessageEvent, IRoomCreator, IRoomObjectController, IRoomObject, IVector3D, LegacyDataType, ObjectRolling, PetType, RoomObjectCategory, RoomObjectType, RoomObjectUserType, RoomObjectVariable } from '@volt/api';
import { AreaHideMessageEvent, CinematicWiredEvent, ConfigurationItemStatesEvent, DiceValueMessageEvent, FloorHeightMapEvent, FurnitureAliasesComposer, FurnitureAliasesEvent, FurnitureDataEvent, FurnitureFloorAddEvent, FurnitureFloorDataParser, FurnitureFloorEvent, FurnitureFloorRemoveEvent, FurnitureFloorUpdateEvent, FurnitureWallAddEvent, FurnitureWallDataParser, FurnitureWallEvent, FurnitureWallRemoveEvent, FurnitureWallUpdateEvent, FurniRecolorUpdateEvent, GetCommunication, GuideSessionEndedMessageEvent, GuideSessionErrorMessageEvent, GuideSessionStartedMessageEvent, IgnoreResultEvent, ItemDataUpdateMessageEvent, ObjectsDataUpdateEvent, ObjectsRollingEvent, OneWayDoorStatusMessageEvent, PetExperienceEvent, PetFigureUpdateEvent, RoomEntryTileMessageEvent, RoomEntryTileMessageParser, RoomHeightMapEvent, RoomHeightMapUpdateEvent, RoomPaintEvent, RoomReadyMessageEvent, RoomUnitChatEvent, RoomUnitChatShoutEvent, RoomUnitChatWhisperEvent, RoomUnitDanceEvent, RoomUnitEffectEvent, RoomUnitEvent, RoomUnitExpressionEvent, RoomUseHabbiconEvent, RoomUnitHandItemEvent, RoomUnitIdleEvent, RoomUnitInfoEvent, RoomUnitNumberEvent, RoomUnitRemoveEvent, RoomUnitStatusEvent, RoomUnitStatusMessage, RoomUnitTypingEvent, RoomVisualizationSettingsEvent, UserInfoEvent, WiredFurniHighlightEvent, WiredFurniMovementData, WiredFurniTransparencyEvent, WiredFurniVisualizationStateEvent, WiredMovementsEvent, WiredUserDirectionUpdateData, WiredUserMovementData, WiredUserHighlightEvent, WiredUserTransparencyEvent, WiredUserVisualizationStateEvent, YouArePlayingGameEvent } from '@volt/communication';
import { GetEventDispatcher, RoomEngineObjectEvent } from '@volt/events';
import { GetRoomSessionManager, GetSessionDataManager } from '@volt/session';
import { Vector3d } from '@volt/utils';
import { FloorHeightMapMessageParser } from '@volt/communication';
import { FurnitureMetadataEvent, ItemRemoveMultipleEvent, ItemsStateUpdateEvent, ObjectRemoveMultipleEvent } from '@volt/communication';
import { GetRoomEngine } from './GetRoomEngine';
import { RoomVariableEnum } from './RoomVariableEnum';
import { ObjectFurnitureHighlightUpdateMessage, ObjectFurnitureTransparencyUpdateMessage, ObjectMoveUpdateMessage, ObjectRoomMapUpdateMessage, RoomObjectUpdateMessage } from './messages';
import { RoomPlaneParser } from './object/RoomPlaneParser';
import { FurnitureStackingHeightMap } from './utils';

const ROOM_OWN_OBJECT_ID = -1;

export class RoomMessageHandler
{
    private static ROOM_USER_WALK_DURATION = 500;
    private static WIRED_MOVEMENT_STATUS_GRACE = 250;
    private static WIRED_MOVEMENT_Z_EPSILON = 0.01;

    private _connection: IConnection = null;
    private _roomEngine: IRoomCreator = null;
    private _planeParser = new RoomPlaneParser();
    private _latestEntryTileEvent: RoomEntryTileMessageEvent = null;
    private _messageEvents: IMessageEvent[] = [];
    private _pendingWiredEffects = new Map<string, Map<string, RoomObjectUpdateMessage>>();
    private _onWiredEffectObjectAddedBound = this.onWiredEffectObjectAdded.bind(this);
    private _activeWiredUserMovements = new Map<number, { expiresAt: number, sourceX: number, sourceY: number, sourceZ: number, targetX: number, targetY: number, targetZ: number }>();
    private _activeRoomUserWalks = new Map<number, { startedAt: number, targetX: number, targetY: number, targetZ: number, duration: number }>();
    private _jumpingUnitIds = new Set<number>();
    private _roomUnitIndexByIdentity = new Map<string, number>();

    private _currentRoomId: number = 0;
    private _ownUserId: number = 0;
    private _ownRoomIndex: number = -1;
    private _initialConnection: boolean = true;
    private _guideId: number = -1;
    private _requesterId: number = -1;

    public async init(): Promise<void>
    {
        this._connection = GetCommunication().connection;
        this._roomEngine = GetRoomEngine();
        if(GetEventDispatcher()) GetEventDispatcher().addEventListener(RoomEngineObjectEvent.ADDED, this._onWiredEffectObjectAddedBound);
        this._messageEvents = [
            new UserInfoEvent(this.onUserInfoEvent.bind(this)),
            new RoomReadyMessageEvent(this.onRoomReadyMessageEvent.bind(this)),
            new RoomPaintEvent(this.onRoomPaintEvent.bind(this)),
            new FloorHeightMapEvent(this.onRoomModelEvent.bind(this)),
            new RoomHeightMapEvent(this.onRoomHeightMapEvent.bind(this)),
            new RoomHeightMapUpdateEvent(this.onRoomHeightMapUpdateEvent.bind(this)),
            new RoomVisualizationSettingsEvent(this.onRoomThicknessEvent.bind(this)),
            new RoomEntryTileMessageEvent(this.onRoomDoorEvent.bind(this)),
            new ObjectsRollingEvent(this.onRoomRollingEvent.bind(this)),
            new WiredMovementsEvent(this.onWiredMovementsEvent.bind(this)),
            new WiredFurniTransparencyEvent(this.onWiredFurniTransparencyEvent.bind(this)),
            new WiredUserTransparencyEvent(this.onWiredUserTransparencyEvent.bind(this)),
            new WiredFurniHighlightEvent(this.onWiredFurniHighlightEvent.bind(this)),
            new CinematicWiredEvent(this.onCinematicWiredEvent.bind(this)),
            new WiredUserHighlightEvent(this.onWiredUserHighlightEvent.bind(this)),
            new WiredFurniVisualizationStateEvent(this.onWiredFurniVisualizationStateEvent.bind(this)),
            new WiredUserVisualizationStateEvent(this.onWiredUserVisualizationStateEvent.bind(this)),
            new ObjectsDataUpdateEvent(this.onObjectsDataUpdateEvent.bind(this)),
            new FurniRecolorUpdateEvent(this.onFurniRecolorUpdateEvent.bind(this)),
            new FurnitureAliasesEvent(this.onFurnitureAliasesEvent.bind(this)),
            new FurnitureFloorAddEvent(this.onFurnitureFloorAddEvent.bind(this)),
            new FurnitureFloorEvent(this.onFurnitureFloorEvent.bind(this)),
            new FurnitureFloorRemoveEvent(this.onFurnitureFloorRemoveEvent.bind(this)),
            new ObjectRemoveMultipleEvent(this.onObjectRemoveMultipleEvent.bind(this)),
            new FurnitureMetadataEvent(this.onFurnitureMetadataEvent.bind(this)),
            new FurnitureFloorUpdateEvent(this.onFurnitureFloorUpdateEvent.bind(this)),
            new FurnitureWallAddEvent(this.onFurnitureWallAddEvent.bind(this)),
            new FurnitureWallEvent(this.onFurnitureWallEvent.bind(this)),
            new FurnitureWallRemoveEvent(this.onFurnitureWallRemoveEvent.bind(this)),
            new ItemRemoveMultipleEvent(this.onItemRemoveMultipleEvent.bind(this)),
            new FurnitureWallUpdateEvent(this.onFurnitureWallUpdateEvent.bind(this)),
            new FurnitureDataEvent(this.onFurnitureDataEvent.bind(this)),
            new ItemDataUpdateMessageEvent(this.onItemDataUpdateMessageEvent.bind(this)),
            new ItemsStateUpdateEvent(this.onItemsStateUpdateEvent.bind(this)),
            new OneWayDoorStatusMessageEvent(this.onOneWayDoorStatusMessageEvent.bind(this)),
            new AreaHideMessageEvent(this.onAreaHideMessageEvent.bind(this)),
            new ConfigurationItemStatesEvent(this.onConfigurationItemStatesEvent.bind(this)),
            new RoomUnitDanceEvent(this.onRoomUnitDanceEvent.bind(this)),
            new RoomUnitEffectEvent(this.onRoomUnitEffectEvent.bind(this)),
            new RoomUnitEvent(this.onRoomUnitEvent.bind(this)),
            new RoomUnitExpressionEvent(this.onRoomUnitExpressionEvent.bind(this)),
            new RoomUseHabbiconEvent(this.onRoomUseHabbiconEvent.bind(this)),
            new RoomUnitHandItemEvent(this.onRoomUnitHandItemEvent.bind(this)),
            new RoomUnitIdleEvent(this.onRoomUnitIdleEvent.bind(this)),
            new RoomUnitInfoEvent(this.onRoomUnitInfoEvent.bind(this)),
            new RoomUnitNumberEvent(this.onRoomUnitNumberEvent.bind(this)),
            new RoomUnitRemoveEvent(this.onRoomUnitRemoveEvent.bind(this)),
            new RoomUnitStatusEvent(this.onRoomUnitStatusEvent.bind(this)),
            new RoomUnitChatEvent(this.onRoomUnitChatEvent.bind(this)),
            new RoomUnitChatShoutEvent(this.onRoomUnitChatEvent.bind(this)),
            new RoomUnitChatWhisperEvent(this.onRoomUnitChatEvent.bind(this)),
            new RoomUnitTypingEvent(this.onRoomUnitTypingEvent.bind(this)),
            new PetFigureUpdateEvent(this.onPetFigureUpdateEvent.bind(this)),
            new PetExperienceEvent(this.onPetExperienceEvent.bind(this)),
            new YouArePlayingGameEvent(this.onYouArePlayingGameEvent.bind(this)),
            new DiceValueMessageEvent(this.onDiceValueMessageEvent.bind(this)),
            new IgnoreResultEvent(this.onIgnoreResultEvent.bind(this)),
            new GuideSessionStartedMessageEvent(this.onGuideSessionStartedMessageEvent.bind(this)),
            new GuideSessionEndedMessageEvent(this.onGuideSessionEndedMessageEvent.bind(this)),
            new GuideSessionErrorMessageEvent(this.onGuideSessionErrorMessageEvent.bind(this))
        ];

        for(const event of this._messageEvents)
        {
            this._connection.addMessageEvent(event);
        }
    }

    public dispose(): void
    {
        if(this._connection)
        {
            for(const event of this._messageEvents)
            {
                this._connection.removeMessageEvent(event);
            }
        }

        this._messageEvents = [];
        this._connection = null;
        if(GetEventDispatcher()) GetEventDispatcher().removeEventListener(RoomEngineObjectEvent.ADDED, this._onWiredEffectObjectAddedBound);
        this._roomEngine = null;
        this._latestEntryTileEvent = null;
        this._activeWiredUserMovements.clear();
        this._pendingWiredEffects.clear();
        this._activeRoomUserWalks.clear();
        this._jumpingUnitIds.clear();
        this._roomUnitIndexByIdentity.clear();
        if(this._planeParser)
        {
            this._planeParser.dispose();
            this._planeParser = null;
        }
    }

    public setRoomId(id: number): void
    {
        if(this._currentRoomId !== 0)
        {
            if(this._roomEngine) this._roomEngine.destroyRoom(this._currentRoomId);
        }

        this._currentRoomId = id;
        this._latestEntryTileEvent = null;
        this._activeWiredUserMovements.clear();
        this._pendingWiredEffects.clear();
        this._activeRoomUserWalks.clear();
        this._jumpingUnitIds.clear();
        this._roomUnitIndexByIdentity.clear();
    }

    public clearRoomId(): void
    {
        this._currentRoomId = 0;
        this._latestEntryTileEvent = null;
        this._activeWiredUserMovements.clear();
        this._pendingWiredEffects.clear();
        this._activeRoomUserWalks.clear();
        this._jumpingUnitIds.clear();
        this._roomUnitIndexByIdentity.clear();
    }

    private onUserInfoEvent(event: UserInfoEvent): void
    {
        if(!(event instanceof UserInfoEvent) || !event.connection) return;

        const parser = event.getParser();

        if(!parser) return;

        this._ownUserId = parser.userInfo.userId;
    }

    private onRoomReadyMessageEvent(event: RoomReadyMessageEvent): void
    {
        const parser = event.getParser();

        if(this._currentRoomId !== parser.roomId)
        {
            this.setRoomId(parser.roomId);
        }

        if(this._roomEngine)
        {
            this._roomEngine.setRoomInstanceModelName(parser.roomId, parser.name);
        }

        // The server sends the room data itself once the room opens (AIR WIN63-202610151745-318700621 asks for nothing).
        if(this._initialConnection)
        {
            event.connection.send(new FurnitureAliasesComposer());

            this._initialConnection = false;
        }
    }

    private onRoomPaintEvent(event: RoomPaintEvent): void
    {
        if(!(event instanceof RoomPaintEvent)) return;

        const parser = event.getParser();

        if(!parser) return;

        const floorType = parser.floorType;
        const wallType = parser.wallType;
        const landscapeType = parser.landscapeType;

        if(this._roomEngine)
        {
            this._roomEngine.updateRoomInstancePlaneType(this._currentRoomId, floorType, wallType, landscapeType);
        }
    }

    private onRoomModelEvent(event: FloorHeightMapEvent): void
    {
        if(!(event instanceof FloorHeightMapEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        const roomMap = this._rebuildFloorGeometry(parser);

        if(!roomMap) return;

        const initialCamera = parser.hasInitialCamera ? new Vector3d(parser.cameraX, parser.cameraY, parser.cameraZ) : null;

        this._roomEngine.createRoomInstance(this._currentRoomId, roomMap, initialCamera);

        // AIR class_56.updateAreaHide runs for every area hide entry of the room init packet.
        for(const area of parser.areaHides)
        {
            this._roomEngine.updateAreaHide(this._currentRoomId, area.furniId, area.on, area.rootX, area.rootY, area.width, area.length, area.invert);
        }
    }

    public applyFloorModelLocally(modelString: string, wallHeight: number, scale: boolean = true): boolean
    {
        if(!this._roomEngine || this._currentRoomId <= 0 || !modelString) return false;

        const parser = new FloorHeightMapMessageParser();

        parser.flush();

        if(!parser.parseModel(modelString, wallHeight, scale)) return false;

        const roomMap = this._rebuildFloorGeometry(parser);

        if(!roomMap) return false;

        const roomObject = this._roomEngine.getRoomObject(this._currentRoomId, ROOM_OWN_OBJECT_ID, RoomObjectCategory.ROOM);

        if(!roomObject) return false;

        const currentMap = roomObject.model.getValue<{ holeMap?: { id: number, x: number, y: number, width: number, height: number, invert: boolean }[] }>(RoomObjectVariable.ROOM_MAP_DATA);

        if(currentMap && currentMap.holeMap && currentMap.holeMap.length)
        {
            for(const hole of currentMap.holeMap)
            {
                if(hole) roomMap.holeMap.push(hole);
            }
        }

        roomObject.processUpdateMessage(new ObjectRoomMapUpdateMessage(roomMap));
        this._rebuildFurnitureStackingMap(parser);
        return true;
    }

    private _rebuildFurnitureStackingMap(parser: FloorHeightMapMessageParser): void
    {
        if(!this._roomEngine) return;

        const width = parser.width;
        const height = parser.height;
        const heightMap = new FurnitureStackingHeightMap(width, height);
        const BLOCKED = FloorHeightMapMessageParser.TILE_BLOCKED;

        let y = 0;

        while(y < height)
        {
            let x = 0;

            while(x < width)
            {
                const tileHeight = parser.getHeight(x, y);
                const isRoomTile = (tileHeight !== BLOCKED);

                heightMap.setTileHeight(x, y, isRoomTile ? tileHeight : 0);
                heightMap.setStackingBlocked(x, y, false);
                heightMap.setIsRoomTile(x, y, isRoomTile);

                x++;
            }

            y++;
        }

        this._roomEngine.setFurnitureStackingHeightMap(this._currentRoomId, heightMap);
        this._roomEngine.refreshTileObjectMap(this._currentRoomId, 'RoomMessageHandler.applyFloorModelLocally');
    }

    private _rebuildFloorGeometry(parser: FloorHeightMapMessageParser)
    {
        const wallGeometry = this._roomEngine.getLegacyWallGeometry(this._currentRoomId);

        if(!wallGeometry) return null;

        this._planeParser.reset();

        const width = parser.width;
        const height = parser.height;

        this._planeParser.initializeTileMap(width, height);

        let entryTile: RoomEntryTileMessageParser = null;

        if(this._latestEntryTileEvent) entryTile = this._latestEntryTileEvent.getParser();

        let doorX = -1;
        let doorY = -1;
        let doorZ = 0;
        let doorDirection = 0;

        let y = 0;

        while(y < height)
        {
            let x = 0;

            while(x < width)
            {
                const tileHeight = parser.getHeight(x, y);

                if(((((y > 0) && (y < (height - 1))) || ((x > 0) && (x < (width - 1)))) && (!(tileHeight == RoomPlaneParser.TILE_BLOCKED))) && ((entryTile == null) || ((x == entryTile.x) && (y == entryTile.y))))
                {
                    if(((parser.getHeight(x, (y - 1)) == RoomPlaneParser.TILE_BLOCKED) && (parser.getHeight((x - 1), y) == RoomPlaneParser.TILE_BLOCKED)) && (parser.getHeight(x, (y + 1)) == RoomPlaneParser.TILE_BLOCKED))
                    {
                        doorX = (x + 0.5);
                        doorY = y;
                        doorZ = tileHeight;
                        doorDirection = 90;
                    }

                    if(((parser.getHeight(x, (y - 1)) == RoomPlaneParser.TILE_BLOCKED) && (parser.getHeight((x - 1), y) == RoomPlaneParser.TILE_BLOCKED)) && (parser.getHeight((x + 1), y) == RoomPlaneParser.TILE_BLOCKED))
                    {
                        doorX = x;
                        doorY = (y + 0.5);
                        doorZ = tileHeight;
                        doorDirection = 180;
                    }
                }

                this._planeParser.setTileHeight(x, y, tileHeight);

                x++;
            }

            y++;
        }

        this._planeParser.setTileHeight(Math.floor(doorX), Math.floor(doorY), doorZ);
        this._planeParser.initializeFromTileData(parser.wallHeight);
        this._planeParser.setTileHeight(Math.floor(doorX), Math.floor(doorY), (doorZ + this._planeParser.wallHeight));

        wallGeometry.scale = parser.scale;
        wallGeometry.initialize(width, height, this._planeParser.floorHeight);

        let heightIterator = (parser.height - 1);

        while(heightIterator >= 0)
        {
            let widthIterator = (parser.width - 1);

            while(widthIterator >= 0)
            {
                wallGeometry.setHeight(widthIterator, heightIterator, this._planeParser.getTileHeight(widthIterator, heightIterator));
                widthIterator--;
            }

            heightIterator--;
        }

        const roomMap = this._planeParser.getMapData();

        roomMap.doors.push({
            x: doorX,
            y: doorY,
            z: doorZ,
            dir: doorDirection
        });

        return roomMap;
    }

    private onRoomHeightMapEvent(event: RoomHeightMapEvent): void
    {
        if(!(event instanceof RoomHeightMapEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        const width = parser.width;
        const height = parser.height;
        const heightMap = new FurnitureStackingHeightMap(width, height);

        let y = 0;

        while(y < height)
        {
            let x = 0;

            while(x < width)
            {
                heightMap.setTileHeight(x, y, parser.getTileHeight(x, y));
                heightMap.setStackingBlocked(x, y, parser.getStackingBlocked(x, y));
                heightMap.setIsRoomTile(x, y, parser.isRoomTile(x, y));

                x++;
            }

            y++;
        }

        this._roomEngine.setFurnitureStackingHeightMap(this._currentRoomId, heightMap);
    }

    private onRoomHeightMapUpdateEvent(event: RoomHeightMapUpdateEvent): void
    {
        if(!(event instanceof RoomHeightMapUpdateEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        const heightMap = this._roomEngine.getFurnitureStackingHeightMap(this._currentRoomId);

        if(!heightMap) return;

        while(parser.next())
        {
            heightMap.setTileHeight(parser.x, parser.y, parser.tileHeight());
            heightMap.setStackingBlocked(parser.x, parser.y, parser.isStackingBlocked());
            heightMap.setIsRoomTile(parser.x, parser.y, parser.isRoomTile());
        }

        this._roomEngine.refreshTileObjectMap(this._currentRoomId, 'RoomMessageHandler.onRoomHeightMapUpdateEvent()');
    }

    private onRoomThicknessEvent(event: RoomVisualizationSettingsEvent): void
    {
        if(!(event instanceof RoomVisualizationSettingsEvent)) return;

        const parser = event.getParser();

        if(!parser) return;

        const visibleWall = !parser.hideWalls;
        const visibleFloor = true;
        const thicknessWall = parser.thicknessWall;
        const thicknessFloor = parser.thicknessFloor;

        if(this._roomEngine)
        {
            this._roomEngine.updateRoomInstancePlaneVisibility(this._currentRoomId, visibleWall, visibleFloor);
            this._roomEngine.updateRoomInstancePlaneThickness(this._currentRoomId, thicknessWall, thicknessFloor);
        }
    }

    private onRoomDoorEvent(event: RoomEntryTileMessageEvent): void
    {
        if(!(event instanceof RoomEntryTileMessageEvent)) return;

        this._latestEntryTileEvent = event;
    }

    private onRoomRollingEvent(event: ObjectsRollingEvent): void
    {
        if(!(event instanceof ObjectsRollingEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        this._roomEngine.updateRoomObjectFloor(this._currentRoomId, parser.rollerId, null, null, 1, null);
        this._roomEngine.updateRoomObjectFloor(this._currentRoomId, parser.rollerId, null, null, 2, null);

        const furnitureRolling = parser.itemsRolling;

        if(furnitureRolling && furnitureRolling.length)
        {
            for(const rollData of furnitureRolling)
            {
                if(!rollData) continue;

                this._roomEngine.rollRoomObjectFloor(this._currentRoomId, rollData.id, rollData.location, rollData.targetLocation);
            }

        }

        const unitRollData = parser.unitRolling;

        if(unitRollData)
        {
            this.applyRollingUnitMovement(unitRollData);
        }
    }

    private onWiredFurniTransparencyEvent(event: WiredFurniTransparencyEvent): void
    {
        if(!(event instanceof WiredFurniTransparencyEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser || !parser.ids.length) return;

        const message = new ObjectFurnitureTransparencyUpdateMessage(parser.transparency, parser.allowClickThrough, parser.easingMode);

        for(const id of parser.ids)
        {
            // AIR class_56.as L306-314: negative ids are wall items (category 20), others floor items (category 10).
            this.applyWiredEffect((id < 0) ? RoomObjectCategory.WALL : RoomObjectCategory.FLOOR, Math.abs(id), 'transparency', message);
        }
    }

    private onWiredUserTransparencyEvent(event: WiredUserTransparencyEvent): void
    {
        if(!(event instanceof WiredUserTransparencyEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser || !parser.ids.length) return;

        const message = new ObjectFurnitureTransparencyUpdateMessage(parser.transparency, parser.allowClickThrough, parser.easingMode);

        for(const id of parser.ids) this.applyWiredEffect(RoomObjectCategory.UNIT, id, 'transparency', message);
    }

    private onCinematicWiredEvent(event: CinematicWiredEvent): void
    {
        if(!(event instanceof CinematicWiredEvent) || !this._roomEngine) return;

        const parser = event.getParser();

        if(parser) this._roomEngine.applyCinematicOperations(parser.roomId, parser.operations);
    }

    private onWiredFurniHighlightEvent(event: WiredFurniHighlightEvent): void
    {
        if(!(event instanceof WiredFurniHighlightEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser || !parser.furniIds.length) return;

        const message = new ObjectFurnitureHighlightUpdateMessage(parser.highlightType, parser.strength, parser.color, parser.animationMode, parser.easingMode);

        for(const id of parser.furniIds)
        {
            this.applyWiredEffect((id < 0) ? RoomObjectCategory.WALL : RoomObjectCategory.FLOOR, Math.abs(id), 'highlight', message);
        }
    }

    private onWiredUserHighlightEvent(event: WiredUserHighlightEvent): void
    {
        if(!(event instanceof WiredUserHighlightEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser || !parser.roomIndices.length) return;

        // AIR class_1993.as:1503 onWiredUserHighlight -> class_56 updateWiredUserHighlight on category 100.
        const message = new ObjectFurnitureHighlightUpdateMessage(parser.highlightType, parser.strength, parser.color, parser.animationMode, parser.easingMode);

        for(const id of parser.roomIndices) this.applyWiredEffect(RoomObjectCategory.UNIT, id, 'highlight', message);
    }

    // AIR class_1993.as:1483 / class_56.as:2994: the state a room already shows, applied without easing (initialize).
    private onWiredFurniVisualizationStateEvent(event: WiredFurniVisualizationStateEvent): void
    {
        if(!(event instanceof WiredFurniVisualizationStateEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        for(const state of parser.transparencies)
        {
            this.applyWiredEffect((state.id < 0) ? RoomObjectCategory.WALL : RoomObjectCategory.FLOOR, Math.abs(state.id), 'transparency',
                new ObjectFurnitureTransparencyUpdateMessage(state.transparency, state.allowClickThrough, state.easingMode, true));
        }

        for(const state of parser.highlights)
        {
            this.applyWiredEffect((state.id < 0) ? RoomObjectCategory.WALL : RoomObjectCategory.FLOOR, Math.abs(state.id), 'highlight',
                new ObjectFurnitureHighlightUpdateMessage(state.highlightType, state.strength, state.color, state.animationMode, state.easingMode, true));
        }
    }

    // AIR class_1993.as:1513 / class_56.as:3060: the same for room units, by room index.
    private onWiredUserVisualizationStateEvent(event: WiredUserVisualizationStateEvent): void
    {
        if(!(event instanceof WiredUserVisualizationStateEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        for(const state of parser.transparencies)
        {
            this.applyWiredEffect(RoomObjectCategory.UNIT, state.id, 'transparency',
                new ObjectFurnitureTransparencyUpdateMessage(state.transparency, state.allowClickThrough, state.easingMode, true));
        }

        for(const state of parser.highlights)
        {
            this.applyWiredEffect(RoomObjectCategory.UNIT, state.id, 'highlight',
                new ObjectFurnitureHighlightUpdateMessage(state.highlightType, state.strength, state.color, state.animationMode, state.easingMode, true));
        }
    }

    // AIR class_56.as L2978-3092: objects that are not ready yet keep the last wired effect and get it when they are added.
    private applyWiredEffect(category: number, objectId: number, kind: string, message: RoomObjectUpdateMessage): void
    {
        const object = this._roomEngine.getRoomObject(this._currentRoomId, objectId, category);

        if(object)
        {
            this.clearPendingWiredEffect(category, objectId, kind);
            object.processUpdateMessage(message);

            return;
        }

        const key = this.getWiredEffectKey(category, objectId);
        let pending = this._pendingWiredEffects.get(key);

        if(!pending)
        {
            pending = new Map<string, RoomObjectUpdateMessage>();
            this._pendingWiredEffects.set(key, pending);
        }

        pending.set(kind, message);
    }

    private clearPendingWiredEffect(category: number, objectId: number, kind: string): void
    {
        const key = this.getWiredEffectKey(category, objectId);
        const pending = this._pendingWiredEffects.get(key);

        if(!pending) return;

        pending.delete(kind);

        if(!pending.size) this._pendingWiredEffects.delete(key);
    }

    private getWiredEffectKey(category: number, objectId: number): string
    {
        return `${this._currentRoomId}:${category}:${objectId}`;
    }

    private onWiredEffectObjectAdded(event: RoomEngineObjectEvent): void
    {
        if(!event || event.type !== RoomEngineObjectEvent.ADDED || !this._roomEngine) return;

        if(event.roomId !== this._currentRoomId) return;

        const key = this.getWiredEffectKey(event.category, event.objectId);
        const pending = this._pendingWiredEffects.get(key);

        if(!pending) return;

        const object = this._roomEngine.getRoomObject(this._currentRoomId, event.objectId, event.category);

        if(!object) return;

        this._pendingWiredEffects.delete(key);

        for(const message of pending.values()) object.processUpdateMessage(message);
    }

    private onWiredMovementsEvent(event: WiredMovementsEvent): void
    {
        if(!(event instanceof WiredMovementsEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        if(parser.userMovements?.length)
        {
            for(const movement of parser.userMovements)
            {
                if(!movement) continue;

                this.applyWiredUserMovement(movement);
            }
        }

        if(parser.furniMovements?.length)
        {
            for(const movement of parser.furniMovements)
            {
                if(!movement) continue;

                this._roomEngine.rollRoomObjectFloor(
                    this._currentRoomId,
                    movement.id,
                    movement.location,
                    movement.targetLocation,
                    movement.duration,
                    new Vector3d(movement.rotation),
                    0,
                    null,
                    null,
                    { overshootTimeMs: movement.overshootTimeMs, curveStrength: movement.curveStrength });
            }
        }

        if(parser.wallItemMovements?.length)
        {
            const wallGeometry = this._roomEngine.getLegacyWallGeometry(this._currentRoomId);

            if(wallGeometry)
            {
                for(const movement of parser.wallItemMovements)
                {
                    const values = movement.values;
                    const direction = movement.enabled ? 'r' : 'l';
                    const source = wallGeometry.getLocation(values[0], values[1], values[2], values[3], direction);
                    const target = wallGeometry.getLocation(values[4], values[5], values[6], values[7], direction);

                    if(!source || !target) continue;

                    this._roomEngine.updateRoomObjectWallLocation(this._currentRoomId, movement.id,
                        this.roundWiredWallLocation(source), this.roundWiredWallLocation(target), values[8]);
                }
            }
        }

        if(parser.userDirectionUpdates?.length)
        {
            for(const update of parser.userDirectionUpdates)
            {
                if(!update) continue;

                this.applyWiredUserDirectionUpdate(update);
            }
        }
    }

    private roundWiredWallLocation(location: IVector3D): IVector3D
    {
        const geometry = this._roomEngine.getRoomInstanceGeometry(this._currentRoomId);
        const screen = geometry?.getScreenPosition(location);
        const raised = geometry?.getScreenPosition(new Vector3d(location.x, location.y, location.z + 0.01));

        if(!screen || !raised) return location;

        const pixelsPerHeight = (screen.y - raised.y) * 100;

        if(!Number.isFinite(pixelsPerHeight) || pixelsPerHeight === 0) return location;

        return new Vector3d(location.x, location.y, location.z + ((screen.y - Math.round(screen.y)) / pixelsPerHeight));
    }

    private applyRollingUnitMovement(movement: ObjectRolling): void
    {
        // isSlide must be set so MovingObjectLogic treats consecutive roller
        // pulses as a chain (queueing + cadence smoothing) instead of
        // restarting a fresh move on every pulse.
        const pose = this.getUnitMovementPose(movement.id, movement.movementType);

        this._roomEngine.updateRoomObjectUserLocation(this._currentRoomId, movement.id, movement.location, movement.targetLocation, false, pose.baseY, null, NaN, true, true);

        this.applyUnitMovementPose(movement.id, pose);
    }

    // A move walks the unit. A slide keeps a sitting or lying unit in its posture at its seat height and only stands a walking one, just like Habbo.
    private getUnitMovementPose(objectId: number, movementType: string): { posture: string, baseY: number }
    {
        const object = this._roomEngine.getRoomObjectUser(this._currentRoomId, objectId);

        if(!object || (object.type === RoomObjectUserType.MONSTER_PLANT)) return { posture: null, baseY: 0 };

        if(movementType === ObjectRolling.MOVE) return { posture: 'mv', baseY: 0 };

        const current = object.model.getValue<string>(RoomObjectVariable.FIGURE_POSTURE);

        if(!current || (current === 'mv') || (current === 'std')) return { posture: 'std', baseY: 0 };

        return { posture: current, baseY: (object.model.getValue<number>(RoomObjectVariable.FIGURE_VERTICAL_OFFSET) || 0) };
    }

    private applyUnitMovementPose(objectId: number, pose: { posture: string, baseY: number }): void
    {
        if(!pose.posture) return;

        const object = this._roomEngine.getRoomObjectUser(this._currentRoomId, objectId);

        if(object?.model.getValue<string>(RoomObjectVariable.FIGURE_POSTURE) === pose.posture) return;

        this._roomEngine.updateRoomObjectUserPosture(this._currentRoomId, objectId, pose.posture);
    }

    private applyWiredUserMovement(movement: WiredUserMovementData): void
    {
        const isSlide = (movement.movementType === ObjectRolling.SLIDE);
        const metadata = { animationType: movement.animationType, jumpPower: movement.jumpPower };

        if(!ObjectMoveUpdateMessage.validCanonical(movement.location, movement.targetLocation,
            new Vector3d(movement.bodyDirection), movement.duration, metadata) || !Number.isFinite(movement.headDirection)) return;

        this.trackWiredUserMovement(movement);

        const pose = this.getUnitMovementPose(movement.id, movement.movementType);

        this._roomEngine.updateRoomObjectUserLocation(
            this._currentRoomId,
            movement.id,
            movement.location,
            movement.targetLocation,
            false,
            pose.baseY,
            new Vector3d(movement.bodyDirection),
            movement.headDirection,
            true,
            isSlide,
            movement.duration,
            metadata);

        this.applyUnitMovementPose(movement.id, pose);
    }

    private trackWiredUserMovement(movement: WiredUserMovementData): void
    {
        this._activeWiredUserMovements.set(movement.id, {
            expiresAt: Date.now() + Math.max(movement.duration, 1) + RoomMessageHandler.WIRED_MOVEMENT_STATUS_GRACE,
            sourceX: movement.location.x,
            sourceY: movement.location.y,
            sourceZ: movement.location.z,
            targetX: movement.targetLocation.x,
            targetY: movement.targetLocation.y,
            targetZ: movement.targetLocation.z
        });
    }

    private shouldSuppressWiredStatusLocation(status: RoomUnitStatusMessage): boolean
    {
        const activeMovement = this._activeWiredUserMovements.get(status.id);

        if(!activeMovement) return false;

        if(activeMovement.expiresAt <= Date.now())
        {
            this._activeWiredUserMovements.delete(status.id);

            return false;
        }

        if(this.shouldDiscardWiredStatusLocation(status, activeMovement)
            || !!this.getMatchedWiredStatusTargetLocation(status, activeMovement))
        {
            this._activeWiredUserMovements.delete(status.id);

            return false;
        }

        return true;
    }

    private getReleasedWiredStatusLocation(status: RoomUnitStatusMessage): IVector3D
    {
        const activeMovement = this._activeWiredUserMovements.get(status.id);

        if(!activeMovement) return null;

        if(activeMovement.expiresAt <= Date.now()) return null;

        if(this.shouldDiscardWiredStatusLocation(status, activeMovement)) return null;

        return this.getMatchedWiredStatusTargetLocation(status, activeMovement);
    }

    private getMatchedWiredStatusTargetLocation(status: RoomUnitStatusMessage, activeMovement: { expiresAt: number, sourceX: number, sourceY: number, sourceZ: number, targetX: number, targetY: number, targetZ: number }): IVector3D
    {
        if(this.matchesWiredMovementTarget(status.x, status.y, (status.z + status.height), activeMovement))
        {
            return new Vector3d(activeMovement.targetX, activeMovement.targetY, activeMovement.targetZ);
        }

        if(status.didMove && this.matchesWiredMovementTarget(status.targetX, status.targetY, status.targetZ, activeMovement))
        {
            return new Vector3d(activeMovement.targetX, activeMovement.targetY, activeMovement.targetZ);
        }

        return null;
    }

    private shouldDiscardWiredStatusLocation(status: RoomUnitStatusMessage, activeMovement: { expiresAt: number, sourceX: number, sourceY: number, sourceZ: number, targetX: number, targetY: number, targetZ: number }): boolean
    {
        if(!status.didMove)
        {
            return !this.matchesWiredMovementSource(status.x, status.y, (status.z + status.height), activeMovement)
                && !this.matchesWiredMovementTarget(status.x, status.y, (status.z + status.height), activeMovement);
        }

        return !this.matchesWiredMovementSource(status.x, status.y, (status.z + status.height), activeMovement)
            && !this.matchesWiredMovementTarget(status.x, status.y, (status.z + status.height), activeMovement)
            && !this.matchesWiredMovementSource(status.targetX, status.targetY, status.targetZ, activeMovement)
            && !this.matchesWiredMovementTarget(status.targetX, status.targetY, status.targetZ, activeMovement);
    }

    private matchesWiredMovementSource(x: number, y: number, z: number, activeMovement: { expiresAt: number, sourceX: number, sourceY: number, sourceZ: number, targetX: number, targetY: number, targetZ: number }): boolean
    {
        if(!activeMovement) return false;

        return this.matchesWiredMovementLocation(x, y, z, activeMovement.sourceX, activeMovement.sourceY, activeMovement.sourceZ);
    }

    private matchesWiredMovementTarget(x: number, y: number, z: number, activeMovement: { expiresAt: number, sourceX: number, sourceY: number, sourceZ: number, targetX: number, targetY: number, targetZ: number }): boolean
    {
        if(!activeMovement) return false;

        return this.matchesWiredMovementLocation(x, y, z, activeMovement.targetX, activeMovement.targetY, activeMovement.targetZ);
    }

    private matchesWiredMovementLocation(x: number, y: number, z: number, movementX: number, movementY: number, movementZ: number): boolean
    {
        return ((x === movementX)
            && (y === movementY)
            && (Math.abs(z - movementZ) <= RoomMessageHandler.WIRED_MOVEMENT_Z_EPSILON));
    }

    private applyWiredUserDirectionUpdate(update: WiredUserDirectionUpdateData): void
    {
        const userObject = this._roomEngine.getRoomObjectUser(this._currentRoomId, update.id);

        if(!userObject) return;

        userObject.setDirection(new Vector3d(update.bodyDirection));

        const model = userObject.model;

        if(!model) return;

        model.setValue(RoomObjectVariable.HEAD_DIRECTION, update.bodyDirection);
    }

    private onObjectsDataUpdateEvent(event: ObjectsDataUpdateEvent): void
    {
        if(!(event instanceof ObjectsDataUpdateEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        for(const object of parser.objects)
        {
            this._roomEngine.updateRoomObjectFloor(this._currentRoomId, object.id, null, null, object.state, object.data);
        }

    }

    // AIR WIN63-202610131318-860371703 `room/class_1993.as:767` `onFurniRecolorUpdate`.
    private onFurniRecolorUpdateEvent(event: FurniRecolorUpdateEvent): void
    {
        if(!(event instanceof FurniRecolorUpdateEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser || !parser.updates) return;

        for(const update of parser.updates)
        {
            this._roomEngine.updateFurnitureColor(this._currentRoomId, update.furniIds, update.red, update.green, update.blue);
        }
    }

    private onFurnitureAliasesEvent(event: FurnitureAliasesEvent): void
    {
        // Nothing to do: the room data arrives without a request.
    }

    private onFurnitureFloorAddEvent(event: FurnitureFloorAddEvent): void
    {
        if(!(event instanceof FurnitureFloorAddEvent) || !event.connection || !this._roomEngine) return;

        const item = event.getParser().item;

        if(!item) return;

        this.addRoomObjectFurnitureFloor(this._currentRoomId, item);
    }

    private onFurnitureFloorEvent(event: FurnitureFloorEvent): void
    {
        if(!(event instanceof FurnitureFloorEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        const totalObjects = parser.items.length;

        let iterator = 0;

        while(iterator < totalObjects)
        {
            const object = parser.items[iterator];

            if(object) this.addRoomObjectFurnitureFloor(this._currentRoomId, object);

            iterator++;
        }

    }

    private onFurnitureFloorRemoveEvent(event: FurnitureFloorRemoveEvent): void
    {
        if(!(event instanceof FurnitureFloorRemoveEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        if(parser.delay > 0)
        {
            setTimeout(() =>
            {
                this._roomEngine.removeRoomObjectFloor(this._currentRoomId, parser.itemId, (parser.isExpired) ? -1 : parser.userId, true);
            }, parser.delay);
        }
        else
        {
            this._roomEngine.removeRoomObjectFloor(this._currentRoomId, parser.itemId, (parser.isExpired) ? -1 : parser.userId, true);
        }
    }

    /**
     * `ObjectRemoveMultiple` (1451). The official
     * `class_1902.onObjectRemoveMultiple` disposes every floor object of the
     * batch and refreshes the tile object map once at the end, instead of once
     * per item as the single remove does.
     */
    private onFurnitureMetadataEvent(event: FurnitureMetadataEvent): void
    {
        if(!(event instanceof FurnitureMetadataEvent) || !event.connection || !this._roomEngine) return;

        if(this._currentRoomId !== 0) this._roomEngine.setFurnitureMetadata(this._currentRoomId, event.getParser().entries);
    }

    private onObjectRemoveMultipleEvent(event: ObjectRemoveMultipleEvent): void
    {
        if(!(event instanceof ObjectRemoveMultipleEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        for(const itemId of parser.ids)
        {
            this._roomEngine.removeRoomObjectFloor(this._currentRoomId, itemId, parser.pickerId, true);
        }

        this._roomEngine.refreshTileObjectMap(this._currentRoomId, 'RoomMessageHandler.onObjectRemoveMultipleEvent()');
    }

    /**
     * `ItemRemoveMultiple` (2204), the wall-item twin of the batch above
     * (`class_1902.onItemRemoveMultiple`).
     */
    private onItemRemoveMultipleEvent(event: ItemRemoveMultipleEvent): void
    {
        if(!(event instanceof ItemRemoveMultipleEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        for(const itemId of parser.itemIds) this._roomEngine.removeRoomObjectWall(this._currentRoomId, itemId, parser.pickerId);

    }

    /**
     * `ItemsStateUpdate` (3697): the batched form of the single wall-item data
     * update (`class_1902.onItemsStateUpdate`).
     */
    private onItemsStateUpdateEvent(event: ItemsStateUpdateEvent): void
    {
        if(!(event instanceof ItemsStateUpdateEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        const updatedIds: number[] = [];

        for(const item of parser.items)
        {
            this._roomEngine.updateRoomObjectWallItemData(this._currentRoomId, item.id, item.itemData);
            updatedIds.push(item.id);
        }

    }

    private onFurnitureFloorUpdateEvent(event: FurnitureFloorUpdateEvent): void
    {
        if(!(event instanceof FurnitureFloorUpdateEvent) || !event.connection || !this._roomEngine) return;

        const item = event.getParser().item;

        if(!item) return;

        const location: IVector3D = new Vector3d(item.x, item.y, item.z);
        const direction: IVector3D = new Vector3d(item.direction);

        this._roomEngine.updateRoomObjectFloor(this._currentRoomId, item.itemId, location, direction, item.data.state, item.data, item.extra);
        this._roomEngine.updateRoomObjectFloorHeight(this._currentRoomId, item.itemId, item.stackHeight);
        this._roomEngine.updateRoomObjectFloorExpiration(this._currentRoomId, item.itemId, item.expires);
    }

    private onFurnitureWallAddEvent(event: FurnitureWallAddEvent): void
    {
        if(!(event instanceof FurnitureWallAddEvent) || !event.connection || !this._roomEngine) return;

        const data = event.getParser().item;

        if(!data) return;

        this.addRoomObjectFurnitureWall(this._currentRoomId, data);
    }

    private onFurnitureWallEvent(event: FurnitureWallEvent): void
    {
        if(!(event instanceof FurnitureWallEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        const totalObjects = parser.items.length;

        let iterator = 0;

        while(iterator < totalObjects)
        {
            const data = parser.items[iterator];

            if(data) this.addRoomObjectFurnitureWall(this._currentRoomId, data);

            iterator++;
        }

    }

    private onFurnitureWallRemoveEvent(event: FurnitureWallRemoveEvent): void
    {
        if(!(event instanceof FurnitureWallRemoveEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        this._roomEngine.removeRoomObjectWall(this._currentRoomId, parser.itemId, parser.userId);
    }

    private onFurnitureWallUpdateEvent(event: FurnitureWallUpdateEvent): void
    {
        if(!(event instanceof FurnitureWallUpdateEvent) || !event.connection || !this._roomEngine) return;

        const wallGeometry = this._roomEngine.getLegacyWallGeometry(this._currentRoomId);

        if(!wallGeometry) return;

        const item = event.getParser().item;

        if(!item) return;

        const location = wallGeometry.getLocation(item.width, item.height, item.localX, item.localY, item.direction);
        const direction = new Vector3d(wallGeometry.getDirection(item.direction));

        this._roomEngine.updateRoomObjectWall(this._currentRoomId, item.itemId, location, direction, item.state, item.stuffData);
        this._roomEngine.updateRoomObjectWallExpiration(this._currentRoomId, item.itemId, item.secondsToExpiration);
    }

    private onFurnitureDataEvent(event: FurnitureDataEvent): void
    {
        if(!(event instanceof FurnitureDataEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        this._roomEngine.updateRoomObjectFloor(this._currentRoomId, parser.furnitureId, null, null, parser.objectData.state, parser.objectData);
    }

    private onItemDataUpdateMessageEvent(event: ItemDataUpdateMessageEvent): void
    {
        if(!(event instanceof ItemDataUpdateMessageEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        this._roomEngine.updateRoomObjectWallItemData(this._currentRoomId, parser.furnitureId, parser.data);
    }

    private onOneWayDoorStatusMessageEvent(event: OneWayDoorStatusMessageEvent): void
    {
        if(!(event instanceof OneWayDoorStatusMessageEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        this._roomEngine.updateRoomObjectFloor(this._currentRoomId, parser.itemId, null, null, parser.state, new LegacyDataType());
    }

    private onAreaHideMessageEvent(event: AreaHideMessageEvent): void
    {
        if(!(event instanceof AreaHideMessageEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();
        const areaData = parser.areaData;

        this._roomEngine.updateAreaHide(this._currentRoomId, areaData.furniId, areaData.on, areaData.rootX, areaData.rootY, areaData.width, areaData.length, areaData.invert);
    }

    private onDiceValueMessageEvent(event: DiceValueMessageEvent): void
    {
        if(!(event instanceof DiceValueMessageEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        this._roomEngine.updateRoomObjectFloor(this._currentRoomId, parser.itemId, null, null, parser.value, new LegacyDataType());
    }

    private onRoomUnitDanceEvent(event: RoomUnitDanceEvent): void
    {
        if(!(event instanceof RoomUnitDanceEvent) || !event.connection || !this._roomEngine) return;

        this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, event.getParser().unitId, RoomObjectVariable.FIGURE_DANCE, event.getParser().danceId);
    }

    private onRoomUnitEffectEvent(event: RoomUnitEffectEvent): void
    {
        if(!(event instanceof RoomUnitEffectEvent) || !event.connection || !this._roomEngine) return;

        this._roomEngine.updateRoomObjectUserEffect(this._currentRoomId, event.getParser().unitId, event.getParser().effectId, event.getParser().delay);
    }

    private onRoomUnitEvent(event: RoomUnitEvent): void
    {
        if(!(event instanceof RoomUnitEvent) || !event.connection || !this._roomEngine) return;

        const users = event.getParser().users;

        if(!users || !users.length) return;

        for(const user of users)
        {
            if(!user) continue;

            const location = new Vector3d(user.x, user.y, user.z);
            const direction = new Vector3d(user.dir);

            if(user.webID > 0)
            {
                const identity = `${ user.userType }_${ user.webID }`;
                const previousRoomIndex = this._roomUnitIndexByIdentity.get(identity);

                if((previousRoomIndex !== undefined) && (previousRoomIndex !== user.roomIndex))
                {
                    this._activeRoomUserWalks.delete(previousRoomIndex);
                    this._jumpingUnitIds.delete(previousRoomIndex);
                    this._roomEngine.removeRoomObjectUser(this._currentRoomId, previousRoomIndex);
                }

                this._roomUnitIndexByIdentity.set(identity, user.roomIndex);
            }

            this._roomEngine.addRoomObjectUser(this._currentRoomId, user.roomIndex, location, direction, user.dir, user.userType, user.figure);

            if(user.webID === this._ownUserId)
            {
                this._ownRoomIndex = user.roomIndex;
                this._roomEngine.setRoomSessionOwnUser(this._currentRoomId, user.roomIndex);
                this._roomEngine.updateRoomObjectUserOwn(this._currentRoomId, user.roomIndex);
            }

            this._roomEngine.updateRoomObjectUserFigure(this._currentRoomId, user.roomIndex, user.figure, user.sex, user.subType, user.isRiding);

            if(RoomObjectUserType.getTypeString(user.userType) === RoomObjectUserType.PET)
            {
                if(this._roomEngine.getPetTypeId(user.figure) === PetType.MONSTERPLANT)
                {
                    this._roomEngine.updateRoomObjectUserPosture(this._currentRoomId, user.roomIndex, user.petPosture);
                }
            }

            this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, user.roomIndex, RoomObjectVariable.FIGURE_IS_MUTED, ((RoomObjectUserType.getTypeString(user.userType) === RoomObjectUserType.USER) && GetSessionDataManager().isUserIgnored(user.webID) ? 1 : 0));
        }

        this.updateGuideMarker();
    }

    private onRoomUnitExpressionEvent(event: RoomUnitExpressionEvent): void
    {
        if(!(event instanceof RoomUnitExpressionEvent) || !event.connection || !this._roomEngine) return;

        this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, event.getParser().unitId, RoomObjectVariable.FIGURE_EXPRESSION, event.getParser().expression);
    }

    private onRoomUseHabbiconEvent(event: RoomUseHabbiconEvent): void
    {
        if(!(event instanceof RoomUseHabbiconEvent) || !event.connection || !this._roomEngine) return;

        this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, event.getParser().unitId, RoomObjectVariable.FIGURE_HABBICON, event.getParser().habbiconId);
    }

    private onRoomUnitHandItemEvent(event: RoomUnitHandItemEvent): void
    {
        if(!(event instanceof RoomUnitHandItemEvent) || !event.connection || !this._roomEngine) return;

        this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, event.getParser().unitId, RoomObjectVariable.FIGURE_CARRY_OBJECT, event.getParser().handId);
    }

    private onRoomUnitIdleEvent(event: RoomUnitIdleEvent): void
    {
        if(!(event instanceof RoomUnitIdleEvent) || !event.connection || !this._roomEngine) return;

        this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, event.getParser().unitId, RoomObjectVariable.FIGURE_SLEEP, (event.getParser().isIdle ? 1 : 0));
    }

    private onRoomUnitInfoEvent(event: RoomUnitInfoEvent): void
    {
        if(!(event instanceof RoomUnitInfoEvent) || !event.connection || !this._roomEngine) return;

        this._roomEngine.updateRoomObjectUserFigure(this._currentRoomId, event.getParser().unitId, event.getParser().figure, event.getParser().gender);
    }

    private onRoomUnitNumberEvent(event: RoomUnitNumberEvent): void
    {
        if(!(event instanceof RoomUnitNumberEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, parser.unitId, RoomObjectVariable.FIGURE_NUMBER_VALUE, parser.value);
    }

    private onRoomUnitRemoveEvent(event: RoomUnitRemoveEvent): void
    {
        if(!(event instanceof RoomUnitRemoveEvent) || !event.connection || !this._roomEngine) return;

        const unitId = event.getParser().unitId;

        this._activeRoomUserWalks.delete(unitId);
        this._jumpingUnitIds.delete(unitId);

        for(const [identity, roomIndex] of this._roomUnitIndexByIdentity)
        {
            if(roomIndex === unitId)
            {
                this._roomUnitIndexByIdentity.delete(identity);

                break;
            }
        }

        this._roomEngine.removeRoomObjectUser(this._currentRoomId, unitId);

        this.updateGuideMarker();
    }

    private onRoomUnitStatusEvent(event: RoomUnitStatusEvent): void
    {
        if(!(event instanceof RoomUnitStatusEvent) || !event.connection || !this._roomEngine) return;

        const statuses = event.getParser().statuses;

        if(!statuses || !statuses.length) return;

        const roomInstance = this._roomEngine.getRoomInstance(this._currentRoomId);

        if(!roomInstance) return;

        const zScale = (roomInstance.model.getValue<number>(RoomVariableEnum.ROOM_Z_SCALE) || 1);

        for(const status of statuses)
        {
            if(!status) continue;

            let height = status.height;

            if(height) height = (height / zScale);

            const releasedWiredLocation = this.getReleasedWiredStatusLocation(status);
            const location = (releasedWiredLocation || new Vector3d(status.x, status.y, (status.z + height)));
            const direction = new Vector3d(status.direction);

            let goal: IVector3D = null;

            if(status.didMove) goal = new Vector3d(status.targetX, status.targetY, status.targetZ);

            this.trackRoomUserWalkStatus(status);

            if(!this.shouldSuppressWiredStatusLocation(status))
            {
                this._roomEngine.updateRoomObjectUserLocation(this._currentRoomId, status.id, location, goal, status.canStandUp, height, direction, status.headDirection);
            }

            this._roomEngine.updateRoomObjectUserFlatControl(this._currentRoomId, status.id, null);

            // Save own user's position for reconnection
            if(status.id === this._ownRoomIndex)
            {
                try
                {
                    sessionStorage.setItem('nitro.session.lastPosX', status.x.toString());
                    sessionStorage.setItem('nitro.session.lastPosY', status.y.toString());
                }
                catch (e)
                { /* ignore */ }
            }

            let isPosture = true;
            let postureUpdate = false;
            let postureType = RoomObjectVariable.STD;
            let parameter = '';
            let moveUpdate = false;
            let swimUpdate = false;
            let jumpPosture = null;
            let jumpParameter = '';

            if(status.actions && status.actions.length)
            {
                for(const action of status.actions)
                {
                    if(!action) continue;

                    switch(action.action)
                    {
                        case 'flatctrl':
                            this._roomEngine.updateRoomObjectUserFlatControl(this._currentRoomId, status.id, action.value);
                            break;
                        case 'sign':
                            if(status.actions.length === 1) isPosture = false;

                            this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, status.id, RoomObjectVariable.FIGURE_SIGN, parseInt(action.value));
                            break;
                        case 'gst':
                            if(status.actions.length === 1) isPosture = false;

                            this._roomEngine.updateRoomObjectUserPetGesture(this._currentRoomId, status.id, action.value);
                            break;
                        case 'wav':
                        case 'mv':
                            moveUpdate = true;
                            postureUpdate = true;
                            postureType = action.action;
                            parameter = action.value;
                            break;
                        case 'swim':
                            swimUpdate = true;
                            postureUpdate = true;
                            postureType = action.action;
                            parameter = action.value;
                            break;
                        // 'wf' marks a wired move for one status update (official hhus, AIR WIN63-202610131318-860371703);
                        // like 'trd' it is no posture (AIR class_1993.onUserUpdate ignores both).
                        case 'wf':
                        case 'trd': break;
                        case 'jmp':
                        case 'jmp-in':
                        case 'jmp-out':
                            jumpPosture = action.action;
                            jumpParameter = action.value;
                            postureUpdate = true;
                            postureType = action.action;
                            parameter = action.value;
                            break;
                        default:
                            postureUpdate = true;
                            postureType = action.action;
                            parameter = action.value;
                            break;
                    }
                }
            }

            if(!moveUpdate && swimUpdate)
            {
                postureUpdate = true;
                postureType = 'float';
            }

            if(jumpPosture !== null)
            {
                postureUpdate = true;
                postureType = jumpPosture;
                parameter = jumpParameter;

                this._jumpingUnitIds.add(status.id);
            }
            else if(this._jumpingUnitIds.delete(status.id) && !postureUpdate)
            {
                postureUpdate = true;
                postureType = RoomObjectVariable.STD;
                parameter = '';
            }

            if(postureUpdate) this._roomEngine.updateRoomObjectUserPosture(this._currentRoomId, status.id, postureType, parameter);
            else if(isPosture) this._roomEngine.updateRoomObjectUserPosture(this._currentRoomId, status.id, RoomObjectVariable.STD, '');
        }

        this.updateGuideMarker();
    }

    private trackRoomUserWalkStatus(status: RoomUnitStatusMessage): void
    {
        if(!status) return;

        if(status.didMove)
        {
            this._activeRoomUserWalks.set(status.id, {
                startedAt: Date.now(),
                targetX: status.targetX,
                targetY: status.targetY,
                targetZ: status.targetZ,
                duration: RoomMessageHandler.ROOM_USER_WALK_DURATION
            });

            return;
        }

        const activeWalk = this._activeRoomUserWalks.get(status.id);

        if(activeWalk)
        {
            const walkExpiresAt = (activeWalk.startedAt + activeWalk.duration + RoomMessageHandler.WIRED_MOVEMENT_STATUS_GRACE);
            const reachedTrackedTarget = ((status.x === activeWalk.targetX)
                && (status.y === activeWalk.targetY)
                && (Math.abs(status.z - activeWalk.targetZ) <= RoomMessageHandler.WIRED_MOVEMENT_Z_EPSILON));

            if(reachedTrackedTarget && (Date.now() < walkExpiresAt)) return;
        }

        this._activeRoomUserWalks.delete(status.id);
    }

    private getActiveRoomUserWalk(id: number): { startedAt: number, targetX: number, targetY: number, targetZ: number, duration: number }
    {
        const activeWalk = this._activeRoomUserWalks.get(id);

        if(!activeWalk) return null;

        const walkExpiresAt = (activeWalk.startedAt + activeWalk.duration + RoomMessageHandler.WIRED_MOVEMENT_STATUS_GRACE);

        if(Date.now() >= walkExpiresAt)
        {
            this._activeRoomUserWalks.delete(id);

            return null;
        }

        return activeWalk;
    }

    private onRoomUnitChatEvent(event: RoomUnitChatEvent): void
    {
        if(!event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        this._roomEngine.updateRoomObjectUserGesture(this._currentRoomId, parser.roomIndex, parser.gesture);
        this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, parser.roomIndex, RoomObjectVariable.FIGURE_TALK, (parser.message.length / 10));
    }

    private onRoomUnitTypingEvent(event: RoomUnitTypingEvent): void
    {
        if(!(event instanceof RoomUnitTypingEvent) || !event.connection || !this._roomEngine) return;

        this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, event.getParser().unitId, RoomObjectVariable.FIGURE_IS_TYPING, event.getParser().isTyping ? 1 : 0);
    }

    private onPetFigureUpdateEvent(event: PetFigureUpdateEvent): void
    {
        if(!(event instanceof PetFigureUpdateEvent) || !event.connection || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        this._roomEngine.updateRoomObjectUserFigure(this._currentRoomId, parser.roomIndex, parser.figureData.figuredata, '', '', parser.isRiding);
    }

    private onPetExperienceEvent(event: PetExperienceEvent): void
    {
        const parser = event.getParser();

        if(!parser) return;

        this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, parser.roomIndex, RoomObjectVariable.FIGURE_GAINED_EXPERIENCE, parser.gainedExperience);
    }

    // AIR onConfigurationItemStates forwards the four room flags to the room engine.
    private onConfigurationItemStatesEvent(event: ConfigurationItemStatesEvent): void
    {
        if(!event || !this._roomEngine) return;

        const parser = event.getParser();

        if(!parser) return;

        this._roomEngine.setHanditemControlBlocked(this._currentRoomId, parser.isHanditemControlBlocked);
        this._roomEngine.setChooserDisabled(this._currentRoomId, parser.chooserDisabled);
        this._roomEngine.setFreeFurniMovementsMode(this._currentRoomId, parser.freeFurniMovementsEnabled);
        this._roomEngine.setInvisibleFurni(this._currentRoomId, parser.invisibleFurni);
        this._roomEngine.setCameraDisabled(this._currentRoomId, parser.cameraDisabled);
    }

    private onYouArePlayingGameEvent(event: YouArePlayingGameEvent): void
    {
        if(!event) return;

        const parser = event.getParser();

        if(!parser) return;

        this._roomEngine.setRoomEngineGameMode(this._currentRoomId, parser.isPlaying);
    }

    private addRoomObjectFurnitureFloor(roomId: number, data: FurnitureFloorDataParser): void
    {
        if(!data || !this._roomEngine) return;

        const location = new Vector3d(data.x, data.y, data.z);
        const direction = new Vector3d(data.direction);

        if(data.spriteName)
        {
            this._roomEngine.addFurnitureFloorByTypeName(roomId, data.itemId, data.spriteName, location, direction, data.state, data.data, data.extra, data.expires, data.usagePolicy, data.userId, data.username, true, true, data.stackHeight);
        }
        else
        {
            this._roomEngine.addFurnitureFloor(roomId, data.itemId, data.spriteId, location, direction, data.state, data.data, data.extra, data.expires, data.usagePolicy, data.userId, data.username, true, true, data.stackHeight);
        }
    }

    private addRoomObjectFurnitureWall(roomId: number, data: FurnitureWallDataParser): void
    {
        if(!data || !this._roomEngine) return;

        const wallGeometry = this._roomEngine.getLegacyWallGeometry(roomId);

        if(!wallGeometry) return;

        let location: IVector3D = null;

        if(!data.isOldFormat)
        {
            location = wallGeometry.getLocation(data.width, data.height, data.localX, data.localY, data.direction);
        }
        else
        {
            //location = wallGeometry.getLocationOldFormat(data.y, data.z, data.direction);
        }

        const direction = new Vector3d(wallGeometry.getDirection(data.direction));

        this._roomEngine.addFurnitureWall(roomId, data.itemId, data.spriteId, location, direction, data.state, data.stuffData, data.secondsToExpiration, data.usagePolicy, data.userId, data.username, true);
    }

    private onIgnoreResultEvent(event: IgnoreResultEvent): void
    {
        if(!event) return;

        const parser = event.getParser();

        if(!parser) return;

        const roomSession = GetRoomSessionManager().getSession(this._currentRoomId);

        if(!roomSession) return;

        const userData = roomSession.userDataManager.getUserData(parser.userId);

        if(!userData) return;

        switch(parser.result)
        {
            case 1:
            case 2:
                this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, userData.roomIndex, RoomObjectVariable.FIGURE_IS_MUTED, 1);
                return;
            case 3:
                this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, userData.roomIndex, RoomObjectVariable.FIGURE_IS_MUTED, 0);
                return;
        }
    }

    private onGuideSessionStartedMessageEvent(event: GuideSessionStartedMessageEvent): void
    {
        const parser = event.getParser();

        this._guideId = parser.guideUserId;
        this._requesterId = parser.requesterUserId;

        this.updateGuideMarker();
    }

    private onGuideSessionEndedMessageEvent(event: GuideSessionEndedMessageEvent): void
    {
        this.removeGuideMarker();
    }

    private onGuideSessionErrorMessageEvent(event: GuideSessionErrorMessageEvent): void
    {
        this.removeGuideMarker();
    }

    private updateGuideMarker(): void
    {
        const userId = GetSessionDataManager().userId;

        this.setUserGuideStatus(this._guideId, ((this._requesterId === userId) ? AvatarGuideStatus.GUIDE : AvatarGuideStatus.NONE));
        this.setUserGuideStatus(this._requesterId, ((this._guideId === userId) ? AvatarGuideStatus.REQUESTER : AvatarGuideStatus.NONE));
    }

    private removeGuideMarker(): void
    {
        this.setUserGuideStatus(this._guideId, AvatarGuideStatus.NONE);
        this.setUserGuideStatus(this._requesterId, AvatarGuideStatus.NONE);

        this._guideId = -1;
        this._requesterId = -1;
    }

    private setUserGuideStatus(userId: number, status: number): void
    {
        const roomSession = GetRoomSessionManager().getSession(this._currentRoomId);

        if(!roomSession) return;

        const userData = roomSession.userDataManager.getDataByType(userId, RoomObjectType.USER);

        if(!userData) return;

        this._roomEngine.updateRoomObjectUserAction(this._currentRoomId, userData.roomIndex, RoomObjectVariable.FIGURE_GUIDE_STATUS, status);
    }

    public get currentRoomId(): number
    {
        return this._currentRoomId;
    }
}
