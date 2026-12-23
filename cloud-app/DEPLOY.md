# 直接上传照片版

手机选择照片后自动上传到“我们的珍藏”。其他设备打开页面或点击“立即同步”即可看到。

## 部署

从 direct-photo-upload 分支创建 Railway 服务，启动命令为 node cloud-app/server.cjs。给服务挂载持久卷，程序会使用 Railway 提供的卷路径。开启服务的公共访问地址后即可使用。

照片和记录保存在持久卷中，请定期备份。此版本的共享地址允许访问者查看、上传和修改内容，适合可以接受这一点的使用场景。现有 GitHub Pages 内容仍然保留。

本地运行可执行 node cloud-app/server.cjs，默认端口为 3000。可用 MEMORY_DATA_DIR 指定持久目录。
