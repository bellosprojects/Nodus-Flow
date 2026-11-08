use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};

const MSG_JSON: u8 = 0x00;
const MSG_FRAME: u8 = 0x01;
const MSG_PING: u8 = 0x02;
const MSG_PONG: u8 = 0x03;

pub struct FrameData {
    pub req_id: u32,
    pub width: u32,
    pub height: u32,
    pub format: u8,
    pub data: Vec<u8>,
}

pub enum Incoming {
    Json(serde_json::Value),
    Frame(FrameData),
    Ping(u64),
    Pong(u64),
}

pub async fn read_message<R: AsyncRead + Unpin>(reader: &mut R) -> std::io::Result<Incoming> {
    let mut kind = [0u8; 1];
    reader.read_exact(&mut kind).await?;
    match kind[0] {
        MSG_JSON => {
            let len = read_u32(reader).await? as usize;
            let mut buf = vec![0u8; len];
            reader.read_exact(&mut buf).await?;
            let v = serde_json::from_slice(&buf)
                .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
            Ok(Incoming::Json(v))
        }
        MSG_FRAME => {
            let req_id = read_u32(reader).await?;
            let width = read_u32(reader).await?;
            let height = read_u32(reader).await?;
            let mut fmt = [0u8; 1];
            reader.read_exact(&mut fmt).await?;
            let format = fmt[0];
            let len = if format == 0 {
                (width as usize) * (height as usize) * 4
            } else {
                read_u32(reader).await? as usize
            };
            let mut data = vec![0u8; len];
            reader.read_exact(&mut data).await?;
            Ok(Incoming::Frame(FrameData { req_id, width, height, format, data }))
        }
        MSG_PING => Ok(Incoming::Ping(read_u64(reader).await?)),
        MSG_PONG => Ok(Incoming::Pong(read_u64(reader).await?)),
        other => Err(std::io::Error::new(
            std::io::ErrorKind::InvalidData,
            format!("unknown message kind: {other:#x}"),
        )),
    }
}

async fn read_u32<R: AsyncRead + Unpin>(reader: &mut R) -> std::io::Result<u32> {
    let mut buf = [0u8; 4];
    reader.read_exact(&mut buf).await?;
    Ok(u32::from_be_bytes(buf))
}

async fn read_u64<R: AsyncRead + Unpin>(reader: &mut R) -> std::io::Result<u64> {
    let mut buf = [0u8; 8];
    reader.read_exact(&mut buf).await?;
    Ok(u64::from_be_bytes(buf))
}

pub async fn write_json<W: AsyncWrite + Unpin>(writer: &mut W, msg: &serde_json::Value) -> std::io::Result<()> {
    let payload = serde_json::to_vec(msg)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
    let mut header = [0u8; 5];
    header[0] = MSG_JSON;
    header[1..5].copy_from_slice(&(payload.len() as u32).to_be_bytes());
    writer.write_all(&header).await?;
    writer.write_all(&payload).await?;
    Ok(())
}

pub async fn write_frame<W: AsyncWrite + Unpin>(
    writer: &mut W, req_id: u32, width: u32, height: u32, data: &[u8],
) -> std::io::Result<()> {
    let mut header = [0u8; 13];
    header[0] = MSG_FRAME;
    header[1..5].copy_from_slice(&req_id.to_be_bytes());
    header[5..9].copy_from_slice(&width.to_be_bytes());
    header[9..13].copy_from_slice(&height.to_be_bytes());
    writer.write_all(&header).await?;
    writer.write_all(data).await?;
    Ok(())
}

pub async fn write_ping<W: AsyncWrite + Unpin>(writer: &mut W, ts: u64) -> std::io::Result<()> {
    let mut buf = [0u8; 9];
    buf[0] = MSG_PING;
    buf[1..9].copy_from_slice(&ts.to_be_bytes());
    writer.write_all(&buf).await
}

pub async fn write_pong<W: AsyncWrite + Unpin>(writer: &mut W, ts: u64) -> std::io::Result<()> {
    let mut buf = [0u8; 9];
    buf[0] = MSG_PONG;
    buf[1..9].copy_from_slice(&ts.to_be_bytes());
    writer.write_all(&buf).await
}