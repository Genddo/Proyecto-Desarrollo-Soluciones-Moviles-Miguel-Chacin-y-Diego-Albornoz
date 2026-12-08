const historyService = require('../services/history.service');

/**
 * ACC-07 - Listar historial personal del usuario autenticado
 */
const getMyHistory = async (req, res) => {
  try {
    const { fecha, idLinea } = req.query;
    const data = await historyService.getPersonalHistory(req.user.id_usuario, {
      fecha,
      idLinea
    });

    return res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    console.error('Error en historyController.getMyHistory:', error.message);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : 'Error al consultar el historial personal.'
    });
  }
};

module.exports = {
  getMyHistory
};