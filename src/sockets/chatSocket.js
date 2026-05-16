module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log('Socket connecté:', socket.id);

    socket.on('join', (userId) => {
      socket.join(`user-${userId}`);
    });

    socket.on('sendMessage', (data) => {
      socket.to(`user-${data.receiver_id}`).emit('newMessage', data);
    });

    socket.on('disconnect', () => {
      console.log('Socket déconnecté:', socket.id);
    });
  });
};
