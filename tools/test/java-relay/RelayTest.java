package vn.hungle.vll; import java.io.*; import java.net.*; import java.nio.charset.StandardCharsets; 
public class RelayTest {
  static int ok=0, bad=0; static void chk(boolean c, String m){ System.out.println((c?"  ✓ ":"  ✗ ")+m); if(c)ok++; else bad++; }
  static ServerSocket http() throws Exception { ServerSocket s=new ServerSocket(0,50,InetAddress.getLoopbackAddress()); new Thread(()->{ while(true){ try{ Socket c=s.accept(); new Thread(()->{ try{ BufferedReader r=new BufferedReader(new InputStreamReader(c.getInputStream())); String l; while((l=r.readLine())!=null && !l.isEmpty()){} c.getOutputStream().write("HTTP/1.1 200 OK\r\nContent-Length: 7\r\nConnection: close\r\n\r\n9.9.9.9".getBytes()); c.close(); }catch(Exception e){} }).start(); }catch(Exception e){return;} } }).start(); return s; }
  // proxy SOCKS5 giả: needAuth → chỉ nhận user u / pass p
  static ServerSocket socks(boolean needAuth) throws Exception { ServerSocket s=new ServerSocket(0,50,InetAddress.getLoopbackAddress()); new Thread(()->{ while(true){ try{ Socket c=s.accept(); new Thread(()->serve(c,needAuth)).start(); }catch(Exception e){return;} } }).start(); return s; }
  static void serve(Socket c, boolean needAuth){ try{ DataInputStream in=new DataInputStream(c.getInputStream()); OutputStream o=c.getOutputStream();
      in.readUnsignedByte(); int n=in.readUnsignedByte(); byte[] ms=new byte[n]; in.readFully(ms); boolean has2=false, has0=false; for(byte b:ms){ if(b==2)has2=true; if(b==0)has0=true; }
      if(needAuth){ if(!has2){ o.write(new byte[]{5,(byte)0xFF}); c.close(); return; } o.write(new byte[]{5,2}); in.readUnsignedByte(); byte[] u=new byte[in.readUnsignedByte()]; in.readFully(u); byte[] p=new byte[in.readUnsignedByte()]; in.readFully(p);
        boolean good=new String(u).equals("u")&&new String(p).equals("p"); o.write(new byte[]{1,(byte)(good?0:1)}); if(!good){c.close();return;} } else o.write(new byte[]{5,0});
      byte[] h=new byte[4]; in.readFully(h); String host; if(h[3]==1){byte[] a=new byte[4]; in.readFully(a); host=InetAddress.getByAddress(a).getHostAddress();} else { byte[] a=new byte[in.readUnsignedByte()]; in.readFully(a); host=new String(a); }
      int port=in.readUnsignedShort(); Socket up=new Socket(host,port); o.write(new byte[]{5,0,0,1,0,0,0,0,0,0});
      new Thread(()->{ try{ up.getInputStream().transferTo(o); }catch(Exception e){} try{c.close();}catch(Exception e){} }).start(); in.transferTo(up.getOutputStream());
    }catch(Exception e){ try{c.close();}catch(Exception x){} } }
  static String get(int relay, int httpPort) { try { HttpURLConnection c=(HttpURLConnection)new URL("http://127.0.0.1:"+httpPort+"/").openConnection(new Proxy(Proxy.Type.SOCKS,new InetSocketAddress("127.0.0.1",relay))); c.setConnectTimeout(5000); c.setReadTimeout(5000); return new String(c.getInputStream().readAllBytes()); } catch(Exception e){ return "ERR "+e.getClass().getSimpleName(); } }
  public static void main(String[] a) throws Exception {
    ServerSocket h=http(), sa=socks(true), sn=socks(false);
    int r=SocksRelay.use("127.0.0.1", sa.getLocalPort(), "u", "p");
    chk(get(r,h.getLocalPort()).equals("9.9.9.9"), "SOCKS5 có user:pass → qua cổng nội bộ lấy được trang");
    r=SocksRelay.use("127.0.0.1", sa.getLocalPort(), "u", "sai"); String g=get(r,h.getLocalPort());
    chk(g.startsWith("ERR") && String.valueOf(SocksRelay.lastErr(false)).contains("user:pass"), "sai mật khẩu → lỗi rõ: "+SocksRelay.lastErr(false));
    r=SocksRelay.use("127.0.0.1", sa.getLocalPort(), "", ""); g=get(r,h.getLocalPort());
    chk(g.startsWith("ERR") && String.valueOf(SocksRelay.lastErr(false)).contains("đòi user:pass"), "proxy đòi mật khẩu mà dòng không có → báo: "+SocksRelay.lastErr(false));
    r=SocksRelay.use("127.0.0.1", sn.getLocalPort(), "", "");
    chk(get(r,h.getLocalPort()).equals("9.9.9.9"), "SOCKS5 không mật khẩu cũng đi qua cổng nội bộ (cùng đường với kiểm IP)");
    int c2=SocksRelay.check("127.0.0.1", sa.getLocalPort(), "u", "p");
    chk(c2!=r && get(c2,h.getLocalPort()).equals("9.9.9.9") && get(r,h.getLocalPort()).equals("9.9.9.9"), "cổng kiểm tra riêng, không cắt cổng ô game");
    ServerSocket dead=new ServerSocket(0); int dp=dead.getLocalPort(); dead.close();
    r=SocksRelay.use("127.0.0.1", dp, "u", "p"); g=get(r,h.getLocalPort());
    chk(g.startsWith("ERR") && String.valueOf(SocksRelay.lastErr(false)).contains("không nối được"), "proxy chết → báo không nối được: "+SocksRelay.lastErr(false));
    java.lang.reflect.Method d=ProxyMan.class.getDeclaredMethod("detect",String.class,int.class); d.setAccessible(true);   // detect() để package-private trong app
    chk("socks5".equals(d.invoke(null,"127.0.0.1",sa.getLocalPort())) && "socks5".equals(d.invoke(null,"127.0.0.1",sn.getLocalPort())), "tự nhận: proxy SOCKS5 (có/không mật khẩu) → socks5");
    chk("http".equals(d.invoke(null,"127.0.0.1",h.getLocalPort())), "tự nhận: proxy HTTP → http");
    chk(d.invoke(null,"127.0.0.1",dp)==null, "tự nhận: cổng chết → không nối được");
    System.out.println(ok+" đạt, "+bad+" lỗi"); System.exit(bad==0?0:1);
  }
}
