from fastapi import APIRouter

router = APIRouter(prefix='/api/monitoring', tags=['monitoring'])


@router.get('/ping')
async def ping():
    return {'status': 'ok'}
