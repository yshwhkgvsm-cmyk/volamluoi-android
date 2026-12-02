package vn.hungle.vll; public class MainActivity { public final H main=new H(); public static class H { public boolean post(Runnable r){ new Thread(r).start(); return true; } } }
